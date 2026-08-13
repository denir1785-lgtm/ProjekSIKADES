# 🗂️ Sistem Arsip Instansi

Aplikasi web full-stack untuk penyimpanan dan pengelolaan arsip digital instansi: login aman
dengan **2FA (TOTP/Google Authenticator)**, role-based access control (RBAC 4 level), kategori
arsip bertingkat, dukungan multi-cabang/unit, dan audit log lengkap.

**Dibangun 100% dengan Node.js core modules — nol dependency eksternal (`"dependencies": {}`).**
Tidak ada Express, tidak ada library database, tidak ada bcrypt/dotenv — semuanya (routing,
autentikasi, session, CSRF, parsing multipart untuk upload file, TOTP untuk 2FA) ditulis dari
nol memakai modul bawaan Node (`http`, `crypto`, `fs`). Ini bukan keterbatasan, tapi keputusan
desain yang disengaja: banyak instansi punya jaringan intranet tertutup tanpa akses internet
untuk `npm install`, dan menghilangkan dependency pihak ketiga berarti menghilangkan risiko
keamanan rantai pasok (supply-chain attack) dari package tersebut.

## Fitur Utama

- 🔐 Login dengan hash password `scrypt`, session cookie ditandatangani (HMAC-SHA256), proteksi CSRF, rate-limiting anti brute-force
- 🔑 **2FA/TOTP** kompatibel Google Authenticator — diimplementasikan dari nol mengikuti RFC 6238
- 👥 RBAC 4 level: Viewer, Staff, Admin Cabang, Super Admin — dicek di server, bukan hanya disembunyikan di UI
- 🗃️ Kategori arsip bertingkat + upload/unduh file (parser `multipart/form-data` custom)
- 🏢 Dukungan multi-cabang/unit dengan data scoping otomatis
- 📜 Audit log lengkap (siapa, kapan, aksi apa, dari IP mana)
- ⚡ Zero dependency — `git clone` lalu langsung `node server.js`, tanpa `npm install`

## Screenshot

| Login | Dashboard |
|---|---|
| ![Login](screenshots/login.png) | ![Dashboard](screenshots/dashboard.png) |

| Arsip (list & filter) | Kategori Arsip |
|---|---|
| ![Arsip](screenshots/arsip.png) | ![Kategori](screenshots/kategori.png) |

| Manajemen Pengguna | Keamanan Akun (2FA) |
|---|---|
| ![Pengguna](screenshots/pengguna.png) | ![Keamanan](screenshots/keamanan.png) |

## Diagram Perancangan Sistem

Untuk keperluan dokumentasi teknis/akademik (mis. laporan tugas akhir), tersedia di folder `docs/`:

- **Entity Relationship Diagram (ERD)** — `docs/erd.png` (sumber: `docs/erd.mmd`, format Mermaid)
- **Use Case Diagram** — `docs/usecase.png` (sumber: `docs/usecase.svg`)

![ERD](docs/erd.png)

![Use Case Diagram](docs/usecase.png)

## 1. Persyaratan

- Node.js versi 18 ke atas ( `node -v` untuk mengecek )
- Tidak perlu database server terpisah, tidak perlu `npm install`

## 2. Menjalankan Aplikasi

```bash
# 1. Clone repo
git clone https://github.com/USERNAME_ANDA/sistem-arsip-instansi.git
cd sistem-arsip-instansi

# 2. Salin file environment contoh, lalu isi SESSION_SECRET dengan nilai acak Anda sendiri
cp .env.example .env
# generate nilai acak untuk SESSION_SECRET:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# lalu tempel hasilnya ke file .env

# 3. Jalankan — tidak perlu npm install sama sekali
node server.js
```

Pada run pertama, aplikasi otomatis membuat:
- 1 cabang default ("Kantor Pusat")
- 4 kategori arsip default (Surat Masuk, Surat Keluar, Keuangan, Kepegawaian)
- 1 akun **super_admin** dengan username `admin` dan password acak yang **ditampilkan sekali
  di terminal**. Catat password ini, lalu segera login dan ganti passwordnya (lihat bagian
  Keamanan di bawah untuk cara mengganti password melalui halaman "Pengguna").

Aplikasi berjalan di `http://localhost:3000` (atau port lain via env `PORT`).

## 3. Struktur Peran (RBAC)

| Role            | Hak Akses                                                             |
|-----------------|------------------------------------------------------------------------|
| `viewer`        | Melihat & mencari arsip, mengunduh file                               |
| `staff`         | + Mengunggah arsip, membuat kategori, mengubah status arsip           |
| `admin_cabang`  | + Menghapus arsip/kategori, mengelola pengguna di cabangnya, melihat audit log |
| `super_admin`   | + Mengelola seluruh cabang/unit, melihat & mengelola semua data lintas cabang |

Setiap pengguna (kecuali `super_admin`) hanya dapat melihat/mengelola arsip dan kategori
di cabangnya sendiri (plus kategori/arsip yang ditandai "Semua Cabang").

## 4. Mengaktifkan 2FA (Verifikasi Dua Langkah)

Setiap pengguna bisa mengaktifkan 2FA sendiri lewat menu **Keamanan**:
1. Login, klik menu "Keamanan"
2. Scan QR code yang muncul memakai Google Authenticator / Microsoft Authenticator / Authy
3. Masukkan 6 digit kode yang muncul di aplikasi tersebut untuk konfirmasi

Setelah aktif, setiap login akan meminta kode 6 digit tambahan setelah password benar.
Implementasi TOTP ada di `lib/totp.js`, mengikuti standar RFC 6238 yang sama dipakai
Google Authenticator — ditulis dari nol tanpa library `speakeasy` atau sejenisnya.

## 5. Fitur Keamanan yang Sudah Diimplementasikan

- **Password hashing** dengan `scrypt` (built-in Node.js crypto), bukan plaintext maupun MD5/SHA biasa
- **Session cookie ditandatangani (HMAC-SHA256)**, `HttpOnly`, `SameSite=Strict`, kedaluwarsa 8 jam
- **CSRF protection**: setiap form POST wajib menyertakan token CSRF yang terikat ke session
- **Rate limiting login**: 5 kali gagal → dikunci 15 menit (mencegah brute-force)
- **RBAC** di setiap endpoint (bukan hanya disembunyikan di tampilan)
- **Session invalidation**: menonaktifkan akun user langsung memutus sesi aktifnya
- **Audit log**: mencatat login/logout gagal & berhasil, upload, unduh, ubah, hapus — lengkap dengan waktu, pengguna, dan IP
- **Header keamanan HTTP**: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`
- **Validasi input** di server (bukan hanya di form HTML)
- Nama file yang disimpan di disk **diacak** (tidak memakai nama asli) untuk mencegah path traversal/penebakan file

### Yang WAJIB dilakukan sebelum dipakai produksi (data arsip sungguhan)

1. **Ganti `SESSION_SECRET`** di `.env` — jangan gunakan nilai default.
2. **Login dan ganti password admin default**, lalu **aktifkan 2FA** segera setelah setup pertama.
3. **Jalankan di belakang HTTPS** — gunakan reverse proxy (Nginx/Caddy) dengan sertifikat TLS,
   atau deploy ke platform yang menyediakan HTTPS otomatis (lihat bagian 6). Tanpa HTTPS, cookie
   session dan password saat login bisa disadap di jaringan.
4. **Backup folder `data/` secara berkala** (terutama `data/uploads/` yang berisi file arsip asli).
5. Batasi akses jaringan (firewall/intranet) sesuai kebijakan keamanan instansi.

## 6. Deploy Gratis untuk Demo (Render / Railway)

Untuk keperluan demo/portofolio, aplikasi ini bisa di-deploy gratis dengan HTTPS otomatis
tanpa perlu beli domain:

**Render.com (free tier):**
1. Push repo ini ke GitHub
2. Di Render, pilih "New Web Service" → hubungkan ke repo GitHub Anda
3. Build Command: (kosongkan, tidak ada dependency untuk di-build)
4. Start Command: `node server.js`
5. Tambahkan environment variable `SESSION_SECRET` di dashboard Render (generate nilai acak seperti di langkah instalasi)
6. Deploy — Anda akan dapat URL seperti `https://nama-app.onrender.com` lengkap dengan HTTPS gratis

**Railway.app** caranya serupa: connect repo, set start command `node server.js`, tambahkan env var `SESSION_SECRET`.

> ⚠️ Catatan untuk demo publik: free tier platform ini biasanya memakai **penyimpanan disk sementara**
> (ephemeral) — data bisa ter-reset saat server di-restart/redeploy. Ini tidak masalah untuk demo
> portofolio, tapi jangan dipakai untuk data arsip sungguhan tanpa penyimpanan permanen (lihat bagian 7).

## 7. Struktur Data

Data disimpan sebagai file JSON di folder `data/` (mode default, cocok untuk skala kecil–menengah):
- `data/users.json`, `data/branches.json`, `data/categories.json`, `data/archives.json`, `data/audit_log.json`
- `data/uploads/` — file arsip asli (nama file diacak di disk, nama asli tersimpan di metadata)

## 8. Migrasi ke Database SQL (untuk skala besar / multi-cabang dengan trafik tinggi)

Struktur data sudah didesain relasional (setiap record punya `id` dan foreign key seperti
`category_id`, `branch_id`, `uploaded_by`) sehingga migrasi ke PostgreSQL/MySQL dapat dilakukan
dengan:
1. Membuat tabel yang sepadan dengan struktur di `lib/db.js` (users, branches, categories, archives, audit_log)
2. Mengganti isi `lib/db.js` dengan implementasi berbasis driver SQL (mis. `pg` untuk PostgreSQL),
   tanpa perlu mengubah `server.js` maupun halaman-halaman lain karena semuanya mengakses data
   lewat fungsi `db.all/find/filter/insert/update/remove` yang sama.
3. Untuk penyimpanan file dalam skala besar, pertimbangkan object storage (mis. MinIO/S3-compatible)
   alih-alih disk lokal.

## 9. Rekomendasi Deployment Produksi (bukan sekadar demo)

- Gunakan **process manager** seperti `pm2` atau `systemd` agar aplikasi otomatis restart jika crash/reboot server:
  ```bash
  pm2 start server.js --name arsip-instansi
  ```
- Gunakan **Nginx sebagai reverse proxy** + sertifikat HTTPS (Let's Encrypt/Certbot atau sertifikat internal instansi)
- Jadwalkan **backup otomatis** folder `data/` (cron job harian ke lokasi terpisah)
- Pertimbangkan menaikkan `SESSION_MAX_AGE_MS` di `lib/auth.js` sesuai kebijakan timeout sesi instansi

## 10. Struktur Folder

```
sistem-arsip-instansi/
├── server.js              # Entry point & routing utama
├── lib/
│   ├── db.js               # Lapisan penyimpanan data (JSON file-based) + pemuat .env
│   ├── auth.js              # Hashing password, session, CSRF, rate limiting, RBAC, pending-2FA cookie
│   ├── totp.js              # Implementasi TOTP (RFC 6238) untuk 2FA, dari nol
│   ├── body.js              # Parser form-urlencoded & multipart (upload file)
│   ├── audit.js             # Pencatatan audit log
│   ├── seed.js               # Data awal (akun admin, cabang, kategori default)
│   ├── views.js              # Layout HTML & halaman login/2FA
│   └── pages/                # Template halaman (dashboard, arsip, kategori, pengguna, keamanan, dll)
├── public/style.css        # Styling aplikasi
├── data/                   # Data JSON & file arsip (dibuat otomatis saat run pertama, di-gitignore)
├── .env.example            # Contoh konfigurasi environment
└── package.json
```

## 11. Batasan yang Perlu Diketahui

- Penyimpanan JSON cocok untuk penggunaan kecil–menengah; untuk trafik/tulis-baca sangat tinggi, migrasikan ke database SQL (lihat bagian 8)
- Belum ada fitur reset password via email (institusi umumnya me-reset password lewat admin secara manual — sudah didukung lewat pembuatan ulang akun oleh admin_cabang/super_admin)
- Belum pernah menjalani audit keamanan/pentest independen — sebelum dipakai untuk arsip instansi resmi (apalagi berklasifikasi), sebaiknya diperiksa tim keamanan/IT terkait terlebih dahulu

## Lisensi

MIT — bebas dipakai, dimodifikasi, dan disebarluaskan. Lihat file `LICENSE`.
