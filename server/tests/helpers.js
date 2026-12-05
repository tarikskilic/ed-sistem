const fs = require('fs');
const path = require('path');
const os = require('os');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';
process.env.SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'test-seed-pass';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ed-test-'));
const dbPath = path.join(tmpDir, 'test.db');
process.env.DB_PATH = dbPath;

let createApp;
let db;

function kurulum() {
  delete require.cache[require.resolve('../db/database')];
  delete require.cache[require.resolve('../app')];

  const database = require('../db/database');
  createApp = require('../app').createApp;
  db = database.db;
  database.init();
}

function kullaniciEkle({ isim, kullanici_adi, sifre, admin = 0, rol_id = null, ilk_giris = 0 }) {
  const hash = bcrypt.hashSync(sifre, 10);
  const sonuc = db.prepare(`
    INSERT INTO kullanicilar (isim, kullanici_adi, sifre_hash, admin, aktif, ilk_giris, rol_id)
    VALUES (?, ?, ?, ?, 1, ?, ?)
  `).run(isim, kullanici_adi, hash, admin ? 1 : 0, ilk_giris, rol_id);
  return sonuc.lastInsertRowid;
}

function dinleyiciBaslat(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

function istek(server, yol, options = {}) {
  const { port } = server.address();
  return fetch(`http://127.0.0.1:${port}${yol}`, options);
}

async function jsonYanit(response) {
  const raw = await response.json();
  if (raw?.success === true && Object.prototype.hasOwnProperty.call(raw, 'data')) {
    return raw.data;
  }
  return raw;
}

async function girisYap(server, kullanici_adi, sifre) {
  const response = await istek(server, '/api/auth/giris', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kullanici_adi, sifre }),
  });
  const data = await jsonYanit(response);
  return { response, token: data.token, kullanici: data.kullanici };
}

function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}

function temizlik() {
  if (db) db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

module.exports = {
  kurulum,
  kullaniciEkle,
  dinleyiciBaslat,
  istek,
  girisYap,
  jsonYanit,
  authHeader,
  temizlik,
  get createApp() { return createApp; },
  get db() { return db; },
};