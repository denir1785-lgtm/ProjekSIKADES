import { layout, esc, ROLE_LABEL } from '../views.js';

export function usersPage({ user, users, branches, csrf, alert }) {
  const rows = users.map((u) => `
    <tr>
      <td><strong>${esc(u.full_name)}</strong><div class="text-muted">@${esc(u.username)}</div></td>
      <td>${ROLE_LABEL[u.role] || u.role}</td>
      <td class="text-muted">${esc(u.branchName || '-')}</td>
      <td>${u.active ? '<span class="pill pill-aktif">aktif</span>' : '<span class="pill pill-musnah">nonaktif</span>'}</td>
      <td>
        ${u.id !== user.id ? `
        <form class="inline" method="POST" action="/users/${u.id}/toggle-active">
          <input type="hidden" name="_csrf" value="${csrf}">
          <button class="btn btn-secondary btn-sm" type="submit">${u.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
        </form>` : '<span class="text-muted">Akun Anda</span>'}
      </td>
    </tr>`).join('');

  const branchOptions = branches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('');
  const roleOptions = (user.role === 'super_admin'
    ? ['viewer', 'staff', 'admin_cabang', 'super_admin']
    : ['viewer', 'staff']
  ).map((r) => `<option value="${r}">${ROLE_LABEL[r]}</option>`).join('');

  const content = `
  <div class="page-header"><div><h1>Manajemen Pengguna</h1><p class="subtitle">Kelola akun dan hak akses staff</p></div></div>

  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Tambah Pengguna Baru</h1>
    <form method="POST" action="/users/create">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-row">
        <div class="form-group"><label>Nama Lengkap</label><input type="text" name="full_name" required></div>
        <div class="form-group"><label>Username</label><input type="text" name="username" required pattern="[a-zA-Z0-9._-]+"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Password Awal</label><input type="password" name="password" required minlength="8"></div>
        <div class="form-group"><label>Role</label><select name="role">${roleOptions}</select></div>
        <div class="form-group"><label>Cabang</label><select name="branch_id">${branchOptions}</select></div>
      </div>
      <button class="btn" type="submit">Buat Akun</button>
    </form>
  </div>

  <div class="card">
    <table>
      <thead><tr><th>Nama</th><th>Role</th><th>Cabang</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;

  return layout({ title: 'Pengguna', user, active: '/users', content, alert });
}
