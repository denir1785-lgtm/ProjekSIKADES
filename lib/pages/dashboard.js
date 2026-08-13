import { layout, esc } from '../views.js';

export function dashboardPage({ user, stats, recent, alert }) {
  const recentRows = recent.length
    ? recent.map((a) => `
      <tr>
        <td><a href="/archives/${a.id}">${esc(a.title)}</a></td>
        <td>${esc(a.categoryName || '-')}</td>
        <td>${esc(a.branchName || '-')}</td>
        <td><span class="pill pill-${a.status}">${esc(a.status)}</span></td>
        <td class="text-muted">${new Date(a.created_at).toLocaleDateString('id-ID')}</td>
      </tr>`).join('')
    : `<tr><td colspan="5" class="empty-state">Belum ada arsip yang diunggah.</td></tr>`;

  const content = `
  <div class="page-header">
    <div>
      <h1>Dashboard</h1>
      <p class="subtitle">Ringkasan arsip di seluruh sistem${user.role !== 'super_admin' ? ' (cabang Anda)' : ''}</p>
    </div>
  </div>

  <div class="stat-grid">
    <div class="stat-card"><div class="value">${stats.totalArchives}</div><div class="label">Total Arsip</div></div>
    <div class="stat-card"><div class="value">${stats.activeArchives}</div><div class="label">Arsip Aktif</div></div>
    <div class="stat-card"><div class="value">${stats.inactiveArchives}</div><div class="label">Arsip Inaktif</div></div>
    <div class="stat-card"><div class="value">${stats.totalCategories}</div><div class="label">Kategori</div></div>
  </div>

  <div class="card">
    <div class="page-header mb-0">
      <h1 style="font-size:16px;">Arsip Terbaru</h1>
      <a href="/archives" class="btn btn-secondary btn-sm">Lihat Semua</a>
    </div>
    <table>
      <thead><tr><th>Judul</th><th>Kategori</th><th>Cabang</th><th>Status</th><th>Tanggal</th></tr></thead>
      <tbody>${recentRows}</tbody>
    </table>
  </div>`;

  return layout({ title: 'Dashboard', user, active: '/', content, alert });
}
