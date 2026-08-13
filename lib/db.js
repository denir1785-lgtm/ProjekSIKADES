// lib/db.js
// Lapisan penyimpanan data sederhana berbasis file JSON.
// Didesain zero-dependency agar aplikasi bisa langsung jalan dengan `node server.js`
// tanpa perlu akses internet untuk instalasi database eksternal.
//
// CATATAN SKALABILITAS:
// Untuk instansi besar / multi-cabang dengan trafik tinggi, pertimbangkan migrasi
// ke PostgreSQL/MySQL. Struktur data di bawah sudah dirancang relasional (id, foreign key)
// sehingga migrasi ke SQL nantinya relatif mudah. Lihat README.md bagian "Migrasi ke Database SQL".

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Pemuat .env minimal (pengganti package `dotenv`, agar tetap zero-dependency).
// Dipanggil di sini karena db.js adalah modul pertama yang di-import server.js.
(function loadDotEnv() {
  const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
})();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const FILES = {
  users: path.join(DATA_DIR, 'users.json'),
  branches: path.join(DATA_DIR, 'branches.json'),
  categories: path.join(DATA_DIR, 'categories.json'),
  archives: path.join(DATA_DIR, 'archives.json'),
  audit_log: path.join(DATA_DIR, 'audit_log.json'),
  counters: path.join(DATA_DIR, 'counters.json'),
};

function ensureFile(file, defaultValue) {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(defaultValue, null, 2));
  }
}

export function initStorage() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  ensureFile(FILES.users, []);
  ensureFile(FILES.branches, []);
  ensureFile(FILES.categories, []);
  ensureFile(FILES.archives, []);
  ensureFile(FILES.audit_log, []);
  ensureFile(FILES.counters, {});
}

// Antrian tulis sederhana per-file agar tidak terjadi race condition saat write beruntun.
const writeLocks = {};
function withLock(key, fn) {
  writeLocks[key] = (writeLocks[key] || Promise.resolve()).then(fn, fn);
  return writeLocks[key];
}

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function writeJSON(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function nextId(collection) {
  const counters = readJSON(FILES.counters);
  counters[collection] = (counters[collection] || 0) + 1;
  writeJSON(FILES.counters, counters);
  return counters[collection];
}

export const db = {
  all(collection) {
    return readJSON(FILES[collection]);
  },
  find(collection, predicate) {
    return readJSON(FILES[collection]).find(predicate);
  },
  filter(collection, predicate) {
    return readJSON(FILES[collection]).filter(predicate);
  },
  insert(collection, record) {
    return withLock(collection, () => {
      const rows = readJSON(FILES[collection]);
      const id = nextId(collection);
      const newRecord = { id, ...record };
      rows.push(newRecord);
      writeJSON(FILES[collection], rows);
      return newRecord;
    });
  },
  update(collection, id, patch) {
    return withLock(collection, () => {
      const rows = readJSON(FILES[collection]);
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      rows[idx] = { ...rows[idx], ...patch, id };
      writeJSON(FILES[collection], rows);
      return rows[idx];
    });
  },
  remove(collection, id) {
    return withLock(collection, () => {
      const rows = readJSON(FILES[collection]);
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      rows.splice(idx, 1);
      writeJSON(FILES[collection], rows);
      return true;
    });
  },
};

export { DATA_DIR, UPLOAD_DIR };
