// lib/auth.js
// Autentikasi berbasis cookie yang ditandatangani (signed cookie) + password hashing scrypt.
// Semua fungsi kriptografi memakai modul bawaan Node.js `crypto` (tidak ada dependency luar).

import crypto from 'crypto';
import { db } from './db.js';

const SESSION_SECRET = process.env.SESSION_SECRET || 'GANTI_SECRET_INI_DI_PRODUKSI_MELALUI_ENV';
const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000; // 8 jam
const COOKIE_NAME = 'arsip_sess';

// ---- Password hashing (scrypt, bawaan Node, setara keamanan bcrypt) ----
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const hashBuffer = Buffer.from(hash, 'hex');
  const testHash = crypto.scryptSync(password, salt, 64);
  if (hashBuffer.length !== testHash.length) return false;
  return crypto.timingSafeEqual(hashBuffer, testHash);
}

// ---- Signed session cookie ----
function sign(payloadB64) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('hex');
}

export function createSessionCookie(userId, sessionVersion) {
  const payload = { uid: userId, sv: sessionVersion, exp: Date.now() + SESSION_MAX_AGE_MS, csrf: crypto.randomBytes(16).toString('hex') };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = sign(payloadB64);
  const value = `${payloadB64}.${sig}`;
  return `${COOKIE_NAME}=${value}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${Math.floor(SESSION_MAX_AGE_MS / 1000)}`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0`;
}

// ---- Pending 2FA cookie ----
// Dipakai di antara "password benar" dan "kode TOTP benar" — sengaja TIDAK diberi hak akses
// apa pun ke data, hanya menyimpan identitas user yang sedang menunggu verifikasi kode.
const PENDING_COOKIE_NAME = 'arsip_2fa_pending';
const PENDING_MAX_AGE_MS = 5 * 60 * 1000; // 5 menit

export function createPendingCookie(userId) {
  const payload = { uid: userId, exp: Date.now() + PENDING_MAX_AGE_MS };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = sign(payloadB64);
  return `${PENDING_COOKIE_NAME}=${payloadB64}.${sig}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${Math.floor(PENDING_MAX_AGE_MS / 1000)}`;
}

export function clearPendingCookie() {
  return `${PENDING_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0`;
}

export function getPendingUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[PENDING_COOKIE_NAME];
  if (!raw) return null;
  const [payloadB64, sig] = raw.split('.');
  if (!payloadB64 || !sig) return null;
  const expectedSig = sign(payloadB64);
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expectedSig, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
  if (!payload.exp || Date.now() > payload.exp) return null;

  const user = db.find('users', (u) => u.id === payload.uid);
  if (!user || !user.active) return null;
  return user;
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  });
  return out;
}

// Mengembalikan { user, csrf } jika session valid, atau null.
export function getSession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[COOKIE_NAME];
  if (!raw) return null;
  const [payloadB64, sig] = raw.split('.');
  if (!payloadB64 || !sig) return null;
  const expectedSig = sign(payloadB64);
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expectedSig, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
  if (!payload.exp || Date.now() > payload.exp) return null;

  const user = db.find('users', (u) => u.id === payload.uid);
  if (!user || !user.active) return null;
  // sessionVersion memungkinkan invalidasi paksa semua sesi user (mis. saat ganti password/nonaktifkan akun)
  if (user.session_version !== payload.sv) return null;

  return { user, csrf: payload.csrf };
}

// ---- Rate limiting login sederhana (in-memory) ----
const loginAttempts = new Map(); // key: ip+username -> { count, lockUntil }
const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 menit

export function checkRateLimit(key) {
  const entry = loginAttempts.get(key);
  if (!entry) return { locked: false };
  if (entry.lockUntil && Date.now() < entry.lockUntil) {
    return { locked: true, retryAfterMs: entry.lockUntil - Date.now() };
  }
  return { locked: false };
}

export function recordFailedLogin(key) {
  const entry = loginAttempts.get(key) || { count: 0, lockUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockUntil = Date.now() + LOCK_DURATION_MS;
    entry.count = 0;
  }
  loginAttempts.set(key, entry);
}

export function clearLoginAttempts(key) {
  loginAttempts.delete(key);
}

// ---- RBAC helper ----
// Urutan hak akses dari terendah ke tertinggi
export const ROLES = ['viewer', 'staff', 'admin_cabang', 'super_admin'];

export function roleAtLeast(userRole, minRole) {
  return ROLES.indexOf(userRole) >= ROLES.indexOf(minRole);
}
