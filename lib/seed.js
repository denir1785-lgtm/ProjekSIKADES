// lib/seed.js
// Menjalankan seed data awal HANYA jika belum ada data (first run).
// Membuat 1 cabang pusat + 1 akun super_admin dengan password acak yang ditampilkan sekali di konsol.

import crypto from 'crypto';
import { db, initStorage } from './db.js';
import { hashPassword } from './auth.js';

export function seedIfEmpty() {
  initStorage();
  const users = db.all('users');
  if (users.length > 0) return; // sudah pernah setup

  const branch = db.insert('branches', { name: 'Kantor Pusat', code: 'PUSAT' });

  db.insert('categories', { name: 'Surat Masuk', parent_id: null, branch_id: null, description: 'Arsip surat masuk' });
  db.insert('categories', { name: 'Surat Keluar', parent_id: null, branch_id: null, description: 'Arsip surat keluar' });
  db.insert('categories', { name: 'Keuangan', parent_id: null, branch_id: null, description: 'Dokumen keuangan & anggaran' });
  db.insert('categories', { name: 'Kepegawaian', parent_id: null, branch_id: null, description: 'SK, kontrak, dan dokumen pegawai' });

  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD || crypto.randomBytes(6).toString('hex');

  db.insert('users', {
    username: 'admin',
    password_hash: hashPassword(initialPassword),
    full_name: 'Administrator',
    role: 'super_admin',
    branch_id: branch.id,
    active: true,
    session_version: 1,
    totp_enabled: false,
    totp_secret: null,
    created_at: new Date().toISOString(),
  });

  console.log('==================================================');
  console.log(' SETUP AWAL SELESAI');
  console.log(' Username : admin');
  console.log(` Password : ${initialPassword}`);
  console.log(' >> SEGERA login dan ganti password ini setelah login pertama kali. <<');
  console.log('==================================================');
}
