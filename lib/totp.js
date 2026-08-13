// lib/totp.js
// Implementasi TOTP (RFC 6238) & Base32 (RFC 4648) murni dengan modul bawaan Node.js `crypto`.
// Kompatibel dengan Google Authenticator, Microsoft Authenticator, Authy, dll.

import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

function base32Encode(buffer) {
  let bits = '';
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0');
  let output = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    output += BASE32_ALPHABET[parseInt(bits.substring(i, i + 5), 2)];
  }
  const remainder = bits.length % 5;
  if (remainder !== 0) {
    const last = bits.substring(bits.length - remainder).padEnd(5, '0');
    output += BASE32_ALPHABET[parseInt(last, 2)];
  }
  return output;
}

function base32Decode(str) {
  str = str.replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
  let bits = '';
  for (const char of str) {
    const val = BASE32_ALPHABET.indexOf(char);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.substring(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function hotp(secretBuffer, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', secretBuffer).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (code % 1000000).toString().padStart(6, '0');
}

export function generateSecret() {
  return base32Encode(crypto.randomBytes(20)); // 160-bit, standar untuk TOTP
}

export function generateTOTP(base32Secret, atMs = Date.now()) {
  const counter = Math.floor(atMs / 1000 / STEP_SECONDS);
  return hotp(base32Decode(base32Secret), counter);
}

// window=1 mentolerir pergeseran waktu ±30 detik (jam HP sedikit tidak presisi)
export function verifyTOTP(base32Secret, token, window = 1) {
  if (!/^\d{6}$/.test(String(token || ''))) return false;
  const now = Date.now();
  for (let w = -window; w <= window; w++) {
    const code = generateTOTP(base32Secret, now + w * STEP_SECONDS * 1000);
    const a = Buffer.from(code);
    const b = Buffer.from(String(token));
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  return false;
}

export function buildOtpAuthUri(username, secret, issuer = 'Sistem Arsip Instansi') {
  const label = encodeURIComponent(`${issuer}:${username}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${label}?${params.toString()}`;
}
