import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { URL } from 'url';

import { db, UPLOAD_DIR } from './lib/db.js';
import { seedIfEmpty } from './lib/seed.js';
import {
  hashPassword, verifyPassword, createSessionCookie, clearSessionCookie,
  getSession, checkRateLimit, recordFailedLogin, clearLoginAttempts, roleAtLeast,
  createPendingCookie, clearPendingCookie, getPendingUser,
} from './lib/auth.js';
import { generateSecret, verifyTOTP, buildOtpAuthUri } from './lib/totp.js';
import { logAudit } from './lib/audit.js';
import { parseBody } from './lib/body.js';
import { loginPage, twoFactorPage, errorPage, esc } from './lib/views.js';
import { dashboardPage } from './lib/pages/dashboard.js';
import { categoriesPage } from './lib/pages/categories.js';
import { archivesListPage, archiveFormPage, archiveDetailPage } from './lib/pages/archives.js';
import { usersPage } from './lib/pages/users.js';
import { branchesPage, auditLogPage } from './lib/pages/misc.js';
import { securityPage } from './lib/pages/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

seedIfEmpty();

// ---------- Helper lookup ----------
function branchName(id) {
  const b = db.find('branches', (x) => x.id === id);
  return b ? b.name : null;
}
function categoryName(id) {
  const c = db.find('categories', (x) => x.id === id);
  return c ? c.name : null;
}
function userName(id) {
  const u = db.find('users', (x) => x.id === id);
  return u ? u.full_name : null;
}

// Non-super_admin hanya boleh melihat data cabangnya sendiri (+ data global branch_id null)
function scopedByBranch(rows, user) {
  if (user.role === 'super_admin') return rows;
  return rows.filter((r) => r.branch_id === user.branch_id || r.branch_id === null);
}

function sendHTML(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(html);
}
function redirect(res, location, cookie) {
  const headers = { Location: location };
  if (cookie) headers['Set-Cookie'] = cookie;
  res.writeHead(302, headers);
  res.end();
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);
    const query = Object.fromEntries(parsedUrl.searchParams.entries());

    // ---------- Static files ----------
    if (pathname.startsWith('/static/')) {
      const filePath = path.join(__dirname, 'public', pathname.replace('/static/', ''));
      if (!filePath.startsWith(path.join(__dirname, 'public'))) return sendHTML(res, 403, 'Forbidden');
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        const mimeMap = {
          '.css': 'text/css; charset=utf-8',
          '.svg': 'image/svg+xml',
          '.png': 'image/png',
          '.ico': 'image/x-icon',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
        };
        res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
        return res.end(fs.readFileSync(filePath));
      }
      return sendHTML(res, 404, 'Not found');
    }

    // Sebagian browser tetap otomatis meminta /favicon.ico di root, terlepas dari tag <link> di <head>
    if (pathname === '/favicon.ico' && req.method === 'GET') {
      const filePath = path.join(__dirname, 'public', 'favicon-32.png');
      if (fs.existsSync(filePath)) {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        return res.end(fs.readFileSync(filePath));
      }
      return sendHTML(res, 404, 'Not found');
    }

    // ---------- Login / Logout (tidak butuh auth) ----------
    if (pathname === '/login' && req.method === 'GET') {
      return sendHTML(res, 200, loginPage({ error: query.error || null }));
    }

    if (pathname === '/login' && req.method === 'POST') {
      const { fields } = await parseBody(req);
      const username = (fields.username || '').trim();
      const password = fields.password || '';
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
      const rlKey = `${ip}:${username}`;

      const rl = checkRateLimit(rlKey);
      if (rl.locked) {
        return sendHTML(res, 429, loginPage({ error: 'Terlalu banyak percobaan gagal. Coba lagi dalam beberapa menit.', locked: true }));
      }

      const user = db.find('users', (u) => u.username === username);
      const valid = user && user.active && verifyPassword(password, user.password_hash);

      if (!valid) {
        recordFailedLogin(rlKey);
        logAudit({ user: null, action: 'LOGIN_FAILED', entity: 'user', detail: `username: ${username}`, req });
        return sendHTML(res, 401, loginPage({ error: 'Username atau password salah.' }));
      }

      clearLoginAttempts(rlKey);

      if (user.totp_enabled) {
        logAudit({ user, action: 'LOGIN_PASSWORD_OK_AWAITING_2FA', entity: 'user', entityId: user.id, req });
        return redirect(res, '/login/verify-2fa', createPendingCookie(user.id));
      }

      logAudit({ user, action: 'LOGIN_SUCCESS', entity: 'user', entityId: user.id, req });
      const cookie = createSessionCookie(user.id, user.session_version || 1);
      return redirect(res, '/', cookie);
    }

    if (pathname === '/login/verify-2fa' && req.method === 'GET') {
      const pendingUser = getPendingUser(req);
      if (!pendingUser) return redirect(res, '/login');
      return sendHTML(res, 200, twoFactorPage({ error: query.error || null }));
    }

    if (pathname === '/login/verify-2fa' && req.method === 'POST') {
      const pendingUser = getPendingUser(req);
      if (!pendingUser) return redirect(res, '/login');

      const { fields } = await parseBody(req);
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
      const rlKey = `2fa:${ip}:${pendingUser.id}`;
      const rl = checkRateLimit(rlKey);
      if (rl.locked) {
        return sendHTML(res, 429, twoFactorPage({ error: 'Terlalu banyak percobaan gagal. Coba lagi dalam beberapa menit.' }));
      }

      const valid = pendingUser.totp_secret && verifyTOTP(pendingUser.totp_secret, fields.token);
      if (!valid) {
        recordFailedLogin(rlKey);
        logAudit({ user: pendingUser, action: 'LOGIN_2FA_FAILED', entity: 'user', entityId: pendingUser.id, req });
        return sendHTML(res, 401, twoFactorPage({ error: 'Kode verifikasi salah atau sudah kedaluwarsa.' }));
      }

      clearLoginAttempts(rlKey);
      logAudit({ user: pendingUser, action: 'LOGIN_SUCCESS', entity: 'user', entityId: pendingUser.id, detail: '2FA verified', req });
      const cookie = createSessionCookie(pendingUser.id, pendingUser.session_version || 1);
      res.setHeader('Set-Cookie', [cookie, clearPendingCookie()]);
      res.writeHead(302, { Location: '/' });
      return res.end();
    }

    if (pathname === '/logout' && req.method === 'POST') {
      const session = getSession(req);
      if (session) logAudit({ user: session.user, action: 'LOGOUT', entity: 'user', entityId: session.user.id, req });
      return redirect(res, '/login', clearSessionCookie());
    }

    // ---------- Semua route di bawah ini butuh login ----------
    const session = getSession(req);
    if (!session) return redirect(res, '/login');
    const { user, csrf } = session;
    user.branchName = branchName(user.branch_id);

    // Verifikasi CSRF untuk semua POST
    if (req.method === 'POST') {
      // Kita perlu membaca body dulu; lakukan sebelum cek supaya field _csrf terbaca.
    }

    function requireRole(minRole) {
      return roleAtLeast(user.role, minRole);
    }
    function forbidden() {
      return sendHTML(res, 403, errorPage(403, 'Anda tidak memiliki akses ke halaman ini.'));
    }

    // ---------- Dashboard ----------
    if (pathname === '/' && req.method === 'GET') {
      const archives = scopedByBranch(db.all('archives'), user);
      const categories = scopedByBranch(db.all('categories'), user);
      const recent = archives
        .slice()
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 8)
        .map((a) => ({ ...a, categoryName: categoryName(a.category_id), branchName: branchName(a.branch_id) }));

      const stats = {
        totalArchives: archives.length,
        activeArchives: archives.filter((a) => a.status === 'aktif').length,
        inactiveArchives: archives.filter((a) => a.status === 'inaktif').length,
        totalCategories: categories.length,
      };
      return sendHTML(res, 200, dashboardPage({ user, stats, recent }));
    }

    // ---------- Categories ----------
    if (pathname === '/categories' && req.method === 'GET') {
      const categories = scopedByBranch(db.all('categories'), user).map((c) => ({
        ...c,
        parentName: c.parent_id ? categoryName(c.parent_id) : null,
        branchName: c.branch_id ? branchName(c.branch_id) : null,
      }));
      const branches = db.all('branches');
      return sendHTML(res, 200, categoriesPage({ user, categories, branches, csrf }));
    }

    if (pathname === '/categories/create' && req.method === 'POST') {
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('staff')) return forbidden();
      const name = (fields.name || '').trim();
      if (!name) return redirect(res, '/categories');
      const branch_id = user.role === 'super_admin' ? (fields.branch_id ? Number(fields.branch_id) : null) : user.branch_id;
      const rec = db.insert('categories', {
        name, parent_id: fields.parent_id ? Number(fields.parent_id) : null,
        branch_id, description: fields.description || '',
      });
      logAudit({ user, action: 'CREATE', entity: 'category', entityId: rec.id, detail: name, req });
      return redirect(res, '/categories');
    }

    if (/^\/categories\/\d+\/delete$/.test(pathname) && req.method === 'POST') {
      const id = Number(pathname.split('/')[2]);
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('admin_cabang')) return forbidden();
      db.remove('categories', id);
      logAudit({ user, action: 'DELETE', entity: 'category', entityId: id, req });
      return redirect(res, '/categories');
    }

    // ---------- Archives ----------
    if (pathname === '/archives' && req.method === 'GET') {
      let archives = scopedByBranch(db.all('archives'), user);
      if (query.q) {
        const q = query.q.toLowerCase();
        archives = archives.filter((a) => a.title.toLowerCase().includes(q) || (a.number || '').toLowerCase().includes(q));
      }
      if (query.category_id) archives = archives.filter((a) => a.category_id === Number(query.category_id));
      if (query.branch_id) archives = archives.filter((a) => a.branch_id === Number(query.branch_id));
      if (query.status) archives = archives.filter((a) => a.status === query.status);

      archives = archives
        .slice()
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((a) => ({
          ...a,
          categoryName: categoryName(a.category_id),
          branchName: branchName(a.branch_id),
          uploadedByName: userName(a.uploaded_by),
        }));

      const categories = scopedByBranch(db.all('categories'), user);
      const branches = db.all('branches');
      return sendHTML(res, 200, archivesListPage({ user, archives, categories, branches, filters: query, csrf }));
    }

    if (pathname === '/archives/new' && req.method === 'GET') {
      if (!requireRole('staff')) return forbidden();
      const categories = scopedByBranch(db.all('categories'), user);
      const branches = db.all('branches');
      return sendHTML(res, 200, archiveFormPage({ user, categories, branches, csrf }));
    }

    if (pathname === '/archives/create' && req.method === 'POST') {
      const { fields, files } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('staff')) return forbidden();

      const title = (fields.title || '').trim();
      const file = files.file;
      if (!title || !fields.category_id || !file) {
        return sendHTML(res, 400, errorPage(400, 'Judul, kategori, dan file wajib diisi.'));
      }

      const branch_id = user.role === 'super_admin' && fields.branch_id ? Number(fields.branch_id) : user.branch_id;

      // Simpan file dengan nama unik agar tidak bentrok / tidak bisa ditebak
      const safeExt = path.extname(file.filename).slice(0, 10).replace(/[^a-zA-Z0-9.]/g, '');
      const storedName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, storedName), file.data);

      const rec = db.insert('archives', {
        title,
        number: fields.number || '',
        category_id: Number(fields.category_id),
        branch_id,
        date: fields.date || null,
        status: fields.status === 'inaktif' ? 'inaktif' : 'aktif',
        description: fields.description || '',
        file_name: file.filename,
        file_stored_name: storedName,
        file_size: file.data.length,
        mime_type: file.mimeType,
        uploaded_by: user.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      logAudit({ user, action: 'CREATE', entity: 'archive', entityId: rec.id, detail: title, req });
      return redirect(res, `/archives/${rec.id}`);
    }

    if (/^\/archives\/\d+$/.test(pathname) && req.method === 'GET') {
      const id = Number(pathname.split('/')[2]);
      const archive = db.find('archives', (a) => a.id === id);
      if (!archive || (user.role !== 'super_admin' && archive.branch_id !== user.branch_id && archive.branch_id !== null)) {
        return sendHTML(res, 404, errorPage(404, 'Arsip tidak ditemukan.'));
      }
      const enriched = {
        ...archive,
        categoryName: categoryName(archive.category_id),
        branchName: branchName(archive.branch_id),
        uploadedByName: userName(archive.uploaded_by),
      };
      const auditTrail = db.filter('audit_log', (l) => l.entity === 'archive' && l.entity_id === id)
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 20);
      return sendHTML(res, 200, archiveDetailPage({ user, archive: enriched, csrf, auditTrail }));
    }

    if (/^\/archives\/\d+\/download$/.test(pathname) && req.method === 'GET') {
      const id = Number(pathname.split('/')[2]);
      const archive = db.find('archives', (a) => a.id === id);
      if (!archive || (user.role !== 'super_admin' && archive.branch_id !== user.branch_id && archive.branch_id !== null)) {
        return sendHTML(res, 404, errorPage(404, 'Arsip tidak ditemukan.'));
      }
      const filePath = path.join(UPLOAD_DIR, archive.file_stored_name);
      if (!fs.existsSync(filePath)) return sendHTML(res, 404, errorPage(404, 'File fisik tidak ditemukan di server.'));
      logAudit({ user, action: 'DOWNLOAD', entity: 'archive', entityId: id, detail: archive.title, req });
      res.writeHead(200, {
        'Content-Type': archive.mime_type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(archive.file_name)}"`,
      });
      return res.end(fs.readFileSync(filePath));
    }

    if (/^\/archives\/\d+\/status$/.test(pathname) && req.method === 'POST') {
      const id = Number(pathname.split('/')[2]);
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('staff')) return forbidden();
      const status = ['aktif', 'inaktif', 'musnah'].includes(fields.status) ? fields.status : 'aktif';
      db.update('archives', id, { status, updated_at: new Date().toISOString() });
      logAudit({ user, action: 'UPDATE_STATUS', entity: 'archive', entityId: id, detail: status, req });
      return redirect(res, `/archives/${id}`);
    }

    if (/^\/archives\/\d+\/delete$/.test(pathname) && req.method === 'POST') {
      const id = Number(pathname.split('/')[2]);
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('admin_cabang')) return forbidden();
      const archive = db.find('archives', (a) => a.id === id);
      if (archive) {
        const filePath = path.join(UPLOAD_DIR, archive.file_stored_name);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        db.remove('archives', id);
        logAudit({ user, action: 'DELETE', entity: 'archive', entityId: id, detail: archive.title, req });
      }
      return redirect(res, '/archives');
    }

    // ---------- Users ----------
    if (pathname === '/users' && req.method === 'GET') {
      if (!requireRole('admin_cabang')) return forbidden();
      let users = db.all('users');
      if (user.role !== 'super_admin') users = users.filter((u) => u.branch_id === user.branch_id);
      users = users.map((u) => ({ ...u, branchName: branchName(u.branch_id) }));
      const branches = user.role === 'super_admin' ? db.all('branches') : db.filter('branches', (b) => b.id === user.branch_id);
      return sendHTML(res, 200, usersPage({ user, users, branches, csrf }));
    }

    if (pathname === '/users/create' && req.method === 'POST') {
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('admin_cabang')) return forbidden();

      const username = (fields.username || '').trim();
      if (!username || !fields.password || fields.password.length < 8) {
        return sendHTML(res, 400, errorPage(400, 'Username wajib diisi dan password minimal 8 karakter.'));
      }
      if (db.find('users', (u) => u.username === username)) {
        return sendHTML(res, 400, errorPage(400, 'Username sudah digunakan.'));
      }
      // admin_cabang hanya boleh membuat role viewer/staff di cabangnya sendiri
      let role = fields.role;
      let branch_id = fields.branch_id ? Number(fields.branch_id) : null;
      if (user.role !== 'super_admin') {
        role = ['viewer', 'staff'].includes(role) ? role : 'viewer';
        branch_id = user.branch_id;
      }

      const rec = db.insert('users', {
        username,
        password_hash: hashPassword(fields.password),
        full_name: fields.full_name || username,
        role,
        branch_id,
        active: true,
        session_version: 1,
        created_at: new Date().toISOString(),
      });
      logAudit({ user, action: 'CREATE', entity: 'user', entityId: rec.id, detail: username, req });
      return redirect(res, '/users');
    }

    if (/^\/users\/\d+\/toggle-active$/.test(pathname) && req.method === 'POST') {
      const id = Number(pathname.split('/')[2]);
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('admin_cabang')) return forbidden();
      const target = db.find('users', (u) => u.id === id);
      if (target && target.id !== user.id) {
        db.update('users', id, { active: !target.active, session_version: (target.session_version || 1) + 1 });
        logAudit({ user, action: target.active ? 'DEACTIVATE' : 'ACTIVATE', entity: 'user', entityId: id, detail: target.username, req });
      }
      return redirect(res, '/users');
    }

    // ---------- Branches ----------
    if (pathname === '/branches' && req.method === 'GET') {
      if (!requireRole('super_admin')) return forbidden();
      const archives = db.all('archives');
      const branches = db.all('branches').map((b) => ({ ...b, archiveCount: archives.filter((a) => a.branch_id === b.id).length }));
      return sendHTML(res, 200, branchesPage({ user, branches, csrf }));
    }

    if (pathname === '/branches/create' && req.method === 'POST') {
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      if (!requireRole('super_admin')) return forbidden();
      const rec = db.insert('branches', { name: fields.name, code: fields.code });
      logAudit({ user, action: 'CREATE', entity: 'branch', entityId: rec.id, detail: fields.name, req });
      return redirect(res, '/branches');
    }

    // ---------- Security / 2FA (self-service, semua role) ----------
    if (pathname === '/security' && req.method === 'GET') {
      const freshUser = db.find('users', (u) => u.id === user.id); // pastikan data terbaru
      if (freshUser.totp_enabled) {
        return sendHTML(res, 200, securityPage({ user, csrf, twoFactorEnabled: true }));
      }
      // Buat secret draft (belum aktif) untuk di-scan, disimpan sementara di record user
      let secret = freshUser.totp_secret_pending;
      if (!secret) {
        secret = generateSecret();
        db.update('users', user.id, { totp_secret_pending: secret });
      }
      const otpauthUri = buildOtpAuthUri(user.username, secret);
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpauthUri)}`;
      return sendHTML(res, 200, securityPage({ user, csrf, qrUrl, manualKey: secret, otpauthUri, twoFactorEnabled: false }));
    }

    if (pathname === '/security/enable-2fa' && req.method === 'POST') {
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      const freshUser = db.find('users', (u) => u.id === user.id);
      const secret = freshUser.totp_secret_pending;
      if (!secret || !verifyTOTP(secret, fields.token)) {
        return sendHTML(res, 400, errorPage(400, 'Kode verifikasi salah. Silakan coba lagi dari halaman Keamanan.'));
      }
      db.update('users', user.id, { totp_secret: secret, totp_secret_pending: null, totp_enabled: true });
      logAudit({ user, action: 'ENABLE_2FA', entity: 'user', entityId: user.id, req });
      return redirect(res, '/security');
    }

    if (pathname === '/security/disable-2fa' && req.method === 'POST') {
      const { fields } = await parseBody(req);
      if (fields._csrf !== csrf) return sendHTML(res, 403, 'CSRF token tidak valid');
      const freshUser = db.find('users', (u) => u.id === user.id);
      if (!verifyPassword(fields.password || '', freshUser.password_hash)) {
        return sendHTML(res, 401, errorPage(401, 'Password salah, 2FA tidak dinonaktifkan.'));
      }
      db.update('users', user.id, { totp_enabled: false, totp_secret: null, totp_secret_pending: null });
      logAudit({ user, action: 'DISABLE_2FA', entity: 'user', entityId: user.id, req });
      return redirect(res, '/security');
    }

    // ---------- Audit log ----------
    if (pathname === '/audit-log' && req.method === 'GET') {
      if (!requireRole('admin_cabang')) return forbidden();
      const logs = db.all('audit_log').sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 200);
      return sendHTML(res, 200, auditLogPage({ user, logs }));
    }

    return sendHTML(res, 404, errorPage(404, 'Halaman tidak ditemukan.'));
  } catch (err) {
    console.error(err);
    if (err.message === 'PAYLOAD_TOO_LARGE') {
      return sendHTML(res, 413, errorPage(413, 'Ukuran file terlalu besar.'));
    }
    return sendHTML(res, 500, errorPage(500, 'Terjadi kesalahan pada server.'));
  }
});

server.listen(PORT, () => {
  console.log(`Sistem Arsip Instansi berjalan di http://localhost:${PORT}`);
});
