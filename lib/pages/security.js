import { layout, esc } from '../views.js';

export function securityPage({ user, csrf, alert, qrUrl, manualKey, otpauthUri, twoFactorEnabled }) {
  const setupBlock = !twoFactorEnabled ? `
  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Aktifkan Verifikasi Dua Langkah (2FA)</h1>
    <p class="text-muted">1. Install aplikasi <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong>, atau <strong>Authy</strong> di HP Anda.<br>
    2. Scan QR code di bawah ini, atau masukkan kode manual jika tidak bisa scan.<br>
    3. Masukkan 6 digit kode yang muncul di aplikasi untuk mengonfirmasi.</p>

    <div style="display:flex; gap:24px; align-items:flex-start; flex-wrap:wrap; margin: 16px 0;">
      <img src="${qrUrl}" alt="QR Code 2FA" width="180" height="180" style="border:1px solid var(--border); border-radius:8px;">
      <div>
        <p class="text-muted" style="margin-bottom:4px;">Tidak bisa scan? Masukkan kode manual ini:</p>
        <code style="background:#f4f6f9; padding:8px 12px; border-radius:6px; font-size:14px; letter-spacing:1px;">${manualKey}</code>
      </div>
    </div>

    <form method="POST" action="/security/enable-2fa">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-group" style="max-width:220px;">
        <label>Kode dari Authenticator</label>
        <input type="text" name="token" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code">
      </div>
      <button class="btn" type="submit">Aktifkan 2FA</button>
    </form>
  </div>` : `
  <div class="card">
    <h1 style="font-size:16px; margin-top:0;">Verifikasi Dua Langkah</h1>
    <p><span class="pill pill-aktif">Aktif</span> — akun Anda dilindungi 2FA.</p>
    <form method="POST" action="/security/disable-2fa" onsubmit="return confirm('Nonaktifkan 2FA? Ini mengurangi keamanan akun Anda.');">
      <input type="hidden" name="_csrf" value="${csrf}">
      <div class="form-group" style="max-width:260px;">
        <label>Masukkan password untuk konfirmasi</label>
        <input type="password" name="password" required>
      </div>
      <button class="btn btn-danger" type="submit">Nonaktifkan 2FA</button>
    </form>
  </div>`;

  const content = `
  <div class="page-header"><div><h1>Keamanan Akun</h1><p class="subtitle">Kelola pengaturan keamanan login Anda</p></div></div>
  ${setupBlock}`;

  return layout({ title: 'Keamanan', user, active: '/security', content, alert });
}
