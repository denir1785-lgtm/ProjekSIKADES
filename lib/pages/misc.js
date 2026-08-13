import { layout, esc } from '../views.js';

export function branchesPage({ user, branches, csrf, alert }) {
  const rows = branches.map((b) => `
    <tr><td><strong>${esc(b.name)}</strong></td><td class="text-muted">${esc(b.code)}</td><td class="text-muted">${b.archiveCount ?? 0}</td></tr>
  `).join('');

  const content = `
  <div class="page-header"><div><h1>Cabang / Unit</h1><p class="subtitle">Daftar cabang atau unit dalam instansi</p></div></div>
  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Tambah Cabang</h1>
    <form method="POST" action="/branches/create">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-row">
        <div class="form-group"><label>Nama Cabang</label><input type="text" name="name" required></div>
        <div class="form-group"><label>Kode Cabang</label><input type="text" name="code" required placeholder="Contoh: JKT-01"></div>
      </div>
      <button class="btn" type="submit">Simpan</button>
    </form>
  </div>
  <div class="card">
    <table><thead><tr><th>Nama</th><th>Kode</th><th>Jumlah Arsip</th></tr></thead><tbody>${rows}</tbody></table>
  </div>`;

  return layout({ title: 'Cabang', user, active: '/branches', content, alert });
}

export function auditLogPage({ user, logs, alert }) {
  const rows = logs.length ? logs.map((l) => `
    <tr>
      <td class="text-muted">${new Date(l.timestamp).toLocaleString('id-ID')}</td>
      <td>${esc(l.username)}</td>
      <td>${esc(l.action)}</td>
      <td class="text-muted">${esc(l.entity || '-')} ${l.entity_id ? '#' + l.entity_id : ''}</td>
      <td class="text-muted">${esc(l.detail || '-')}</td>
      <td class="text-muted">${esc(l.ip || '-')}</td>
    </tr>`).join('') : `<tr><td colspan="6" class="empty-state">Belum ada log.</td></tr>`;

  const content = `
  <div class="page-header"><div><h1>Log Aktivitas</h1><p class="subtitle">Audit trail seluruh aktivitas sistem (200 terbaru)</p></div></div>
  <div class="card">
    <table>
      <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Entitas</th><th>Detail</th><th>IP</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;

  return layout({ title: 'Log Aktivitas', user, active: '/audit-log', content, alert });
}
