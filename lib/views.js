// lib/views.js
// Kumpulan template HTML (server-side rendering, tanpa dependency template engine).

export function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// ==========================================================================
// Logo & ikon — SVG buatan sendiri (ganti emoji), senada palet maroon/kuningan
// ==========================================================================

export function logoMark(size = 30) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1" y="1" width="30" height="30" rx="6" fill="#6b1f2a"/>
    <path d="M6 12.5c0-1.1.9-2 2-2h5l2 2.4h9c1.1 0 2 .9 2 2v7.6c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2v-10z" fill="#efe0d8"/>
    <path d="M6 14.3h20v5.8c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2v-5.8z" fill="#a9812f"/>
  </svg>`;
}

const ICONS = {
  dashboard: 'M3 3h6v6H3V3zm8 0h6v6h-6V3zM3 11h6v6H3v-6zm8 0h6v6h-6v-6z',
  archive: 'M3 4h14v3H3V4zm1 3h12v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7zm4 3h4',
  tag: 'M10 3H4a1 1 0 0 0-1 1v6a1 1 0 0 0 .3.7l7 7a1 1 0 0 0 1.4 0l6-6a1 1 0 0 0 0-1.4l-7-7A1 1 0 0 0 10 3z M6.5 6.5h.01',
  users: 'M7 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm7 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM1.5 16c.5-3 2.7-5 5.5-5s5 2 5.5 5M11 11c2.5 0 4.7 2 5.2 5',
  building: 'M4 17V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v13M4 17h13M4 17H2m9-13v13m4-9h2a1 1 0 0 1 1 1v8M6.5 6.5h1m3 0h1m-5 3h1m3 0h1m-5 3h1m3 0h1',
  clock: 'M10 5.5V10l3 2M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  shield: 'M10 2l6.5 2.5v5c0 4.6-2.8 7.9-6.5 8.5-3.7-.6-6.5-3.9-6.5-8.5v-5L10 2z M7.3 10l2 2 3.4-3.8',
};

function icon(name, size = 16) {
  const d = ICONS[name];
  if (!d) return '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    ${d.split('M').filter(Boolean).map((seg) => `<path d="M${seg}"/>`).join('')}
  </svg>`;
}

// Cap/stempel bundar bertulisan melengkung — elemen ciri khas halaman login
export function stampSVG() {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <path id="stampCirclePath" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0"/>
    </defs>
    <circle cx="50" cy="50" r="46" fill="none" stroke="#6b1f2a" stroke-width="1.6" stroke-dasharray="1.5 3.2"/>
    <circle cx="50" cy="50" r="37" fill="none" stroke="#6b1f2a" stroke-width="1.3"/>
    <circle cx="50" cy="50" r="30" fill="none" stroke="#6b1f2a" stroke-width="0.6"/>
    <text font-family="'IBM Plex Mono', monospace" font-size="6.6" letter-spacing="2.6" fill="#6b1f2a">
      <textPath href="#stampCirclePath" startOffset="2%">SISTEM ARSIP • TERDAFTAR • RESMI •</textPath>
    </text>
    <g transform="translate(50 50)" stroke="#6b1f2a" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M-11 -6h9l3 3.6h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-21a2 2 0 0 1-2-2v-16.6z"/>
    </g>
  </svg>`;
}

// ==========================================================================
// Navigasi & layout utama
// ==========================================================================

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', minRole: 'viewer', icon: 'dashboard' },
  { href: '/archives', label: 'Arsip', minRole: 'viewer', icon: 'archive' },
  { href: '/categories', label: 'Kategori', minRole: 'staff', icon: 'tag' },
  { href: '/users', label: 'Pengguna', minRole: 'admin_cabang', icon: 'users' },
  { href: '/branches', label: 'Cabang', minRole: 'super_admin', icon: 'building' },
  { href: '/audit-log', label: 'Log Aktivitas', minRole: 'admin_cabang', icon: 'clock' },
  { href: '/security', label: 'Keamanan', minRole: 'viewer', icon: 'shield' },
];

const ROLE_ORDER = ['viewer', 'staff', 'admin_cabang', 'super_admin'];
const ROLE_LABEL = {
  viewer: 'Viewer',
  staff: 'Staff Arsip',
  admin_cabang: 'Admin Cabang',
  super_admin: 'Super Admin',
};

function headMeta(title) {
  return `<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="alternate icon" href="/static/favicon-32.png" type="image/png">
<link rel="apple-touch-icon" href="/static/apple-touch-icon.png">
<title>${esc(title)} · Sistem Arsip Instansi</title>
<link rel="stylesheet" href="/static/style.css">`;
}

export function layout({ title, user, active, content, alert }) {
  const nav = NAV_ITEMS.filter((item) => ROLE_ORDER.indexOf(user.role) >= ROLE_ORDER.indexOf(item.minRole))
    .map((item) => `<a href="${item.href}" class="tab-link ${active === item.href ? 'active' : ''}" title="${esc(item.label)}">${icon(item.icon)}<span>${item.label}</span></a>`)
    .join('');

  const alertHtml = alert ? `<div class="alert alert-${alert.type}">${esc(alert.message)}</div>` : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
${headMeta(title)}
</head>
<body>
<div class="shell">
  <aside class="sidebar">
    <div class="sidebar-brand">
      <div class="mark">${logoMark(30)}</div>
      <div class="word">Arsip Instansi<small>Sistem Kearsipan Digital</small></div>
    </div>
    <nav class="sidebar-nav">${nav}</nav>
    <div class="sidebar-foot">
      <div class="sidebar-user">
        <span class="name">${esc(user.full_name)}</span>
        <span class="role">${ROLE_LABEL[user.role] || user.role}</span>
      </div>
      <form method="POST" action="/logout">
        <button class="btn btn-secondary btn-sm" type="submit" style="width:100%">Keluar</button>
      </form>
    </div>
  </aside>
  <div class="main">
    <div class="container">
      ${alertHtml}
      ${content}
    </div>
  </div>
</div>
</body>
</html>`;
}

export function loginPage({ error, locked }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
${headMeta('Masuk')}
</head>
<body>
<div class="login-wrap">
  <div class="login-card-wrap">
    <div class="login-stamp">${stampSVG()}</div>
    <div class="login-card">
      <p class="eyebrow">Akses Internal Instansi</p>
      <h1>Sistem Arsip Instansi</h1>
      <p class="sub">Masuk dengan akun yang terdaftar untuk mengelola arsip.</p>
      ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ''}
      <form method="POST" action="/login">
        <div class="form-group">
          <label>Username</label>
          <input type="text" name="username" required autofocus ${locked ? 'disabled' : ''}>
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" name="password" required ${locked ? 'disabled' : ''}>
        </div>
        <button class="btn" type="submit" style="width:100%" ${locked ? 'disabled' : ''}>Masuk</button>
      </form>
    </div>
  </div>
</div>
</body>
</html>`;
}

export function twoFactorPage({ error }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
${headMeta('Verifikasi 2FA')}
</head>
<body>
<div class="login-wrap">
  <div class="login-card-wrap">
    <div class="login-stamp">${stampSVG()}</div>
    <div class="login-card">
      <p class="eyebrow">Langkah Kedua</p>
      <h1>Verifikasi Dua Langkah</h1>
      <p class="sub">Masukkan 6 digit kode dari aplikasi authenticator Anda.</p>
      ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ''}
      <form method="POST" action="/login/verify-2fa">
        <div class="form-group">
          <label>Kode Verifikasi</label>
          <input type="text" name="token" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autofocus autocomplete="one-time-code" class="mono" style="letter-spacing:.3em; text-align:center; font-size:18px;">
        </div>
        <button class="btn" type="submit" style="width:100%">Verifikasi</button>
      </form>
    </div>
  </div>
</div>
</body>
</html>`;
}

export function errorPage(code, message) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
${headMeta(`Error ${code}`)}
</head>
<body>
<div class="login-wrap">
  <div class="login-card-wrap" style="width:380px;">
    <div class="login-card" style="text-align:center;">
      <p class="eyebrow">Pemberitahuan Sistem</p>
      <h1 style="font-size:44px; font-family:var(--font-display); color:var(--maroon-900);">${code}</h1>
      <p class="sub" style="margin-bottom:22px;">${esc(message)}</p>
      <a class="btn" href="/">Kembali ke Dashboard</a>
    </div>
  </div>
</div>
</body>
</html>`;
}

export { ROLE_LABEL, icon };
