import { layout, esc } from '../views.js';
import { roleAtLeast } from '../auth.js';

export function categoriesPage({ user, categories, branches, csrf, alert }) {
  const canManage = roleAtLeast(user.role, 'staff');
  const canDelete = roleAtLeast(user.role, 'admin_cabang');

  const rows = categories.length
    ? categories.map((c) => `
      <tr>
        <td><strong>${esc(c.name)}</strong></td>
        <td class="text-muted">${esc(c.parentName || '-')}</td>
        <td class="text-muted">${esc(c.branchName || 'Semua Cabang')}</td>
        <td class="text-muted">${esc(c.description || '-')}</td>
        <td>
          ${canDelete ? `
          <form class="inline" method="POST" action="/categories/${c.id}/delete" onsubmit="return confirm('Hapus kategori ini?');">
            <input type="hidden" name="_csrf" value="${csrf}">
            <button class="btn btn-danger btn-sm" type="submit">Hapus</button>
          </form>` : ''}
        </td>
      </tr>`).join('')
    : `<tr><td colspan="5" class="empty-state">Belum ada kategori.</td></tr>`;

  const parentOptions = categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  const branchOptions = branches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('');

  const formCard = canManage ? `
  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Tambah Kategori Baru</h1>
    <form method="POST" action="/categories/create">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-row">
        <div class="form-group">
          <label>Nama Kategori</label>
          <input type="text" name="name" required placeholder="Contoh: Surat Masuk">
        </div>
        <div class="form-group">
          <label>Kategori Induk (opsional)</label>
          <select name="parent_id"><option value="">- Tidak ada -</option>${parentOptions}</select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Cabang</label>
          <select name="branch_id">
            ${user.role === 'super_admin' ? `<option value="">Semua Cabang (Global)</option>${branchOptions}` : `<option value="${user.branch_id}">${esc(user.branchName || 'Cabang Saya')}</option>`}
          </select>
        </div>
        <div class="form-group">
          <label>Deskripsi (opsional)</label>
          <input type="text" name="description" placeholder="Keterangan singkat kategori">
        </div>
      </div>
      <button class="btn" type="submit">Simpan Kategori</button>
    </form>
  </div>` : '';

  const content = `
  <div class="page-header">
    <div><h1>Kategori Arsip</h1><p class="subtitle">Kelola struktur kategori penyimpanan arsip</p></div>
  </div>
  ${formCard}
  <div class="card">
    <table>
      <thead><tr><th>Nama</th><th>Induk</th><th>Cabang</th><th>Deskripsi</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;

  return layout({ title: 'Kategori Arsip', user, active: '/categories', content, alert });
}
