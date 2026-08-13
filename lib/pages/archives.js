import { layout, esc } from '../views.js';
import { roleAtLeast } from '../auth.js';

export function archivesListPage({ user, archives, categories, branches, filters, csrf, alert }) {
  const canUpload = roleAtLeast(user.role, 'staff');

  const rows = archives.length
    ? archives.map((a) => `
      <tr>
        <td><a href="/archives/${a.id}">${esc(a.title)}</a><div class="text-muted">${esc(a.number || '')}</div></td>
        <td class="text-muted">${esc(a.categoryName || '-')}</td>
        <td class="text-muted">${esc(a.branchName || '-')}</td>
        <td><span class="pill pill-${a.status}">${esc(a.status)}</span></td>
        <td class="text-muted">${a.date ? new Date(a.date).toLocaleDateString('id-ID') : '-'}</td>
        <td class="text-muted">${esc(a.uploadedByName || '-')}</td>
      </tr>`).join('')
    : `<tr><td colspan="6" class="empty-state">Tidak ada arsip yang cocok dengan filter.</td></tr>`;

  const catOptions = categories.map((c) => `<option value="${c.id}" ${filters.category_id == c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const branchOptions = branches.map((b) => `<option value="${b.id}" ${filters.branch_id == b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
  const statusOptions = ['aktif', 'inaktif', 'musnah'].map((s) => `<option value="${s}" ${filters.status === s ? 'selected' : ''}>${s}</option>`).join('');

  const content = `
  <div class="page-header">
    <div><h1>Arsip</h1><p class="subtitle">${archives.length} dokumen ditemukan</p></div>
    ${canUpload ? `<a href="/archives/new" class="btn">+ Unggah Arsip</a>` : ''}
  </div>

  <form method="GET" action="/archives" class="filter-bar card">
    <input type="text" name="q" placeholder="Cari judul / nomor arsip..." value="${esc(filters.q || '')}">
    <select name="category_id"><option value="">Semua Kategori</option>${catOptions}</select>
    ${user.role === 'super_admin' ? `<select name="branch_id"><option value="">Semua Cabang</option>${branchOptions}</select>` : ''}
    <select name="status"><option value="">Semua Status</option>${statusOptions}</select>
    <button class="btn btn-secondary" type="submit">Filter</button>
    <a href="/archives" class="btn btn-secondary">Reset</a>
  </form>

  <div class="card">
    <table>
      <thead><tr><th>Judul / No. Arsip</th><th>Kategori</th><th>Cabang</th><th>Status</th><th>Tanggal</th><th>Diunggah oleh</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;

  return layout({ title: 'Arsip', user, active: '/archives', content, alert });
}

export function archiveFormPage({ user, categories, branches, csrf, alert }) {
  const catOptions = categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  const branchOptions = branches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('');

  const content = `
  <div class="page-header"><div><h1>Unggah Arsip Baru</h1></div></div>
  <div class="card">
    <form method="POST" action="/archives/create" enctype="multipart/form-data">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-row">
        <div class="form-group"><label>Judul Arsip *</label><input type="text" name="title" required></div>
        <div class="form-group"><label>Nomor Arsip</label><input type="text" name="number" placeholder="Contoh: 123/ARS/2026"></div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Kategori *</label>
          <select name="category_id" required><option value="">- Pilih -</option>${catOptions}</select>
        </div>
        <div class="form-group">
          <label>Cabang</label>
          <select name="branch_id">
            ${user.role === 'super_admin' ? branchOptions : `<option value="${user.branch_id}">${esc(user.branchName || 'Cabang Saya')}</option>`}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Tanggal Dokumen</label><input type="date" name="date"></div>
        <div class="form-group">
          <label>Status</label>
          <select name="status"><option value="aktif">Aktif</option><option value="inaktif">Inaktif</option></select>
        </div>
      </div>
      <div class="form-group"><label>Deskripsi</label><textarea name="description" rows="3"></textarea></div>
      <div class="form-group"><label>File Dokumen *</label><input type="file" name="file" required></div>
      <button class="btn" type="submit">Simpan Arsip</button>
      <a href="/archives" class="btn btn-secondary">Batal</a>
    </form>
  </div>`;

  return layout({ title: 'Unggah Arsip', user, active: '/archives', content, alert });
}

export function archiveDetailPage({ user, archive, csrf, alert, auditTrail }) {
  const canEdit = roleAtLeast(user.role, 'staff');
  const canDelete = roleAtLeast(user.role, 'admin_cabang');

  const auditRows = auditTrail.map((l) => `
    <tr><td class="text-muted">${new Date(l.timestamp).toLocaleString('id-ID')}</td><td>${esc(l.username)}</td><td>${esc(l.action)}</td></tr>
  `).join('');

  const content = `
  <div class="page-header">
    <div><h1>${esc(archive.title)}</h1><p class="subtitle">${esc(archive.number || 'Tanpa nomor arsip')}</p></div>
    <div>
      <a href="/archives/${archive.id}/download" class="btn">Unduh File</a>
      ${canDelete ? `
      <form class="inline" method="POST" action="/archives/${archive.id}/delete" onsubmit="return confirm('Hapus arsip ini secara permanen?');">
        <input type="hidden" name="_csrf" value="${csrf}">
        <button class="btn btn-danger" type="submit">Hapus</button>
      </form>` : ''}
    </div>
  </div>

  <div class="card">
    <table>
      <tr><th style="width:180px;">Kategori</th><td>${esc(archive.categoryName || '-')}</td></tr>
      <tr><th>Cabang</th><td>${esc(archive.branchName || '-')}</td></tr>
      <tr><th>Status</th><td><span class="pill pill-${archive.status}">${esc(archive.status)}</span></td></tr>
      <tr><th>Tanggal Dokumen</th><td>${archive.date ? new Date(archive.date).toLocaleDateString('id-ID') : '-'}</td></tr>
      <tr><th>Deskripsi</th><td>${esc(archive.description || '-')}</td></tr>
      <tr><th>Nama File</th><td>${esc(archive.file_name)} <span class="text-muted">(${Math.round(archive.file_size / 1024)} KB)</span></td></tr>
      <tr><th>Diunggah oleh</th><td>${esc(archive.uploadedByName)} pada ${new Date(archive.created_at).toLocaleString('id-ID')}</td></tr>
    </table>
  </div>

  ${canEdit ? `
  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Ubah Status Arsip</h1>
    <form method="POST" action="/archives/${archive.id}/status">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-row">
        <div class="form-group">
          <select name="status">
            <option value="aktif" ${archive.status === 'aktif' ? 'selected' : ''}>Aktif</option>
            <option value="inaktif" ${archive.status === 'inaktif' ? 'selected' : ''}>Inaktif</option>
            <option value="musnah" ${archive.status === 'musnah' ? 'selected' : ''}>Musnah (Retensi Habis)</option>
          </select>
        </div>
        <button class="btn" type="submit" style="align-self:flex-start;">Perbarui Status</button>
      </div>
    </form>
  </div>` : ''}

  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Riwayat Aktivitas (Audit Trail)</h1>
    <table>
      <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th></tr></thead>
      <tbody>${auditRows || '<tr><td colspan="3" class="empty-state">Belum ada aktivitas.</td></tr>'}</tbody>
    </table>
  </div>`;

  return layout({ title: archive.title, user, active: '/archives', content, alert });
}
