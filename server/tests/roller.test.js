// Rol yönetimi (server/routes/roller.js) entegrasyon testleri.
// Kapsam: GET listeleme + varsayılan rol seed'i, auth koruması, admin yetki
// kontrolü, POST doğrulama/duplicate, PUT olmayan id, DELETE atanmış üye koruması
// ve başarılı silme.

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./helpers');

before(() => {
  h.kurulum();
  // NOT: kurulum() 'admin' kullanıcısını seed eder; bu yüzden farklı adlar kullanıyoruz.
  h.kullaniciEkle({ isim: 'Rol Üye', kullanici_adi: 'roluye', sifre: 'parola123', admin: 0 });
  h.kullaniciEkle({ isim: 'Rol Yönetici', kullanici_adi: 'rolyonetici', sifre: 'parola123', admin: 1 });
});

after(() => h.temizlik());

async function sunucuylaCalis(fn) {
  const server = await h.dinleyiciBaslat(h.createApp());
  try {
    return await fn(server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function tokenUret(kullanici_adi) {
  const k = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get(kullanici_adi);
  return jwt.sign({ id: k.id }, process.env.JWT_SECRET);
}

describe('GET /api/roller', () => {
  it('authli kullanıcı için 200 döner ve varsayılan roller seed edilir', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/roller', {
        headers: h.authHeader(tokenUret('roluye')),
      });
      assert.equal(response.status, 200);
      const roller = await h.jsonYanit(response);
      assert.ok(Array.isArray(roller));
      assert.equal(roller.length, 4);
      const isimler = roller.map((r) => r.isim);
      assert.ok(isimler.includes('SDR/RF'));
    });
  });

  it('token olmadan 401 döner', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/roller');
      assert.equal(response.status, 401);
    });
  });
});

describe('POST /api/roller', () => {
  it('admin olmayan kullanıcı 403 ile reddedilir', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/roller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('roluye')) },
        body: JSON.stringify({ isim: 'Yetkisiz Rol' }),
      });
      assert.equal(response.status, 403);
    });
  });

  it('admin ama isim eksikse 400 döner', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/roller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('rolyonetici')) },
        body: JSON.stringify({ renk: '#123456' }),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /gerekli/i);
    });
  });

  it('admin geçerli yeni isimle 201 döner ve db\'de oluşur', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/roller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('rolyonetici')) },
        body: JSON.stringify({ isim: 'Yeni Rol A', renk: '#abcdef' }),
      });
      assert.equal(response.status, 201);
      const body = await h.jsonYanit(response);
      assert.equal(body.isim, 'Yeni Rol A');
      assert.ok(body.id);

      const dbRol = h.db.prepare('SELECT * FROM roller WHERE id = ?').get(body.id);
      assert.ok(dbRol);
      assert.equal(dbRol.isim, 'Yeni Rol A');
    });
  });

  it('admin var olan isimle (duplicate) 400 döner', async () => {
    await sunucuylaCalis(async (server) => {
      // 'Yeni Rol A' önceki testte oluşturuldu; aynı isimle tekrar dene.
      const response = await h.istek(server, '/api/roller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('rolyonetici')) },
        body: JSON.stringify({ isim: 'Yeni Rol A' }),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /zaten var/i);
    });
  });
});

describe('PUT /api/roller/:id', () => {
  it('admin olmayan bir id ile 404 döner', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/roller/999999', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('rolyonetici')) },
        body: JSON.stringify({ isim: 'Olmayan' }),
      });
      assert.equal(response.status, 404);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /bulunamadı/i);
    });
  });
});

describe('DELETE /api/roller/:id', () => {
  it('role atanmış üye varken 400 döner', async () => {
    // Yeni bir rol oluştur ve o role atanmış bir kullanıcı ekle.
    const sonuc = h.db
      .prepare('INSERT INTO roller (isim, harita_dosya, renk) VALUES (?, ?, ?)')
      .run('Atanmış Rol', null, '#185FA5');
    const rolId = sonuc.lastInsertRowid;
    h.kullaniciEkle({ isim: 'Atanan Üye', kullanici_adi: 'atananuye', sifre: 'parola123', admin: 0, rol_id: rolId });

    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/roller/${rolId}`, {
        method: 'DELETE',
        headers: h.authHeader(tokenUret('rolyonetici')),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /atanmış üyeler var/i);
    });

    // Rol hâlâ duruyor olmalı.
    const dbRol = h.db.prepare('SELECT id FROM roller WHERE id = ?').get(rolId);
    assert.ok(dbRol);
  });

  it('admin atanmamış rolü silebilir, 200 döner ve db\'den silinir', async () => {
    const sonuc = h.db
      .prepare('INSERT INTO roller (isim, harita_dosya, renk) VALUES (?, ?, ?)')
      .run('Silinecek Rol', null, '#185FA5');
    const rolId = sonuc.lastInsertRowid;

    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/roller/${rolId}`, {
        method: 'DELETE',
        headers: h.authHeader(tokenUret('rolyonetici')),
      });
      assert.equal(response.status, 200);
      const body = await h.jsonYanit(response);
      assert.match(body.mesaj, /silindi/i);
    });

    const dbRol = h.db.prepare('SELECT id FROM roller WHERE id = ?').get(rolId);
    assert.equal(dbRol, undefined);
  });
});
