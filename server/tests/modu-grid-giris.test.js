const { test, before, after } = require('node:test');
const assert = require('node:assert');
const bcrypt = require('bcryptjs');
const helpers = require('./helpers');
const { kurulum, dinleyiciBaslat, istek, jsonYanit, temizlik } = helpers;

// sistem_yetkileri'ni acikca ayarlayan kullanici ekleyici (helper bunu desteklemiyor)
function uyeEkle({ kullanici_adi, sifre, sistem_yetkileri, admin = 0 }) {
  const hash = bcrypt.hashSync(sifre, 10);
  return helpers.db.prepare(`
    INSERT INTO kullanicilar (isim, kullanici_adi, sifre_hash, admin, aktif, ilk_giris, sistem_yetkileri)
    VALUES (?, ?, ?, ?, 1, 0, ?)
  `).run(kullanici_adi, kullanici_adi, hash, admin ? 1 : 0, JSON.stringify(sistem_yetkileri)).lastInsertRowid;
}

function giris(server, kullanici_adi, sifre, sistem) {
  return istek(server, '/api/auth/giris', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Aktif-Sistem': sistem },
    body: JSON.stringify({ kullanici_adi, sifre, sistem }),
  });
}

let server;

before(async () => {
  kurulum();
  uyeEkle({ kullanici_adi: 'grid_uye', sifre: 'parola123', sistem_yetkileri: ['modu-grid'] });
  uyeEkle({ kullanici_adi: 'cift_uye', sifre: 'parola123', sistem_yetkileri: ['teknofest', 'modu-grid'] });
  uyeEkle({ kullanici_adi: 'tek_uye', sifre: 'parola123', sistem_yetkileri: ['teknofest'] });
  const { createApp } = require('./helpers');
  server = await dinleyiciBaslat(createApp());
});

after(() => {
  if (server) server.close();
  temizlik();
});

test('modu-grid yetkili uye modu-grid sistemine giris yapabilir', async () => {
  const res = await giris(server, 'grid_uye', 'parola123', 'modu-grid');
  assert.strictEqual(res.status, 200);
  const data = await jsonYanit(res);
  assert.ok(data.token, 'token donmeli');
  assert.strictEqual(data.kullanici.aktif_sistem, 'modu-grid');
});

test('cift yetkili uye her iki sisteme de giris yapabilir', async () => {
  const r1 = await giris(server, 'cift_uye', 'parola123', 'modu-grid');
  assert.strictEqual(r1.status, 200);
  const r2 = await giris(server, 'cift_uye', 'parola123', 'teknofest');
  assert.strictEqual(r2.status, 200);
});

test('sadece teknofest yetkili uye modu-grid girisinde 403 alir', async () => {
  const res = await giris(server, 'tek_uye', 'parola123', 'modu-grid');
  assert.strictEqual(res.status, 403);
});

test('modu-grid yetkili uye teknofest girisinde 403 alir', async () => {
  const res = await giris(server, 'grid_uye', 'parola123', 'teknofest');
  assert.strictEqual(res.status, 403);
});

test('modu-grid uye giris sonrasi /auth/ben modu-grid header ile calisir', async () => {
  const girisRes = await giris(server, 'grid_uye', 'parola123', 'modu-grid');
  const { token } = await jsonYanit(girisRes);
  const benRes = await istek(server, '/api/auth/ben', {
    headers: { Authorization: `Bearer ${token}`, 'X-Aktif-Sistem': 'modu-grid' },
  });
  assert.strictEqual(benRes.status, 200);
});
