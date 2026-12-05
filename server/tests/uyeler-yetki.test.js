// Üye/kullanıcı yönetimi (routes/uyeler.js) için güvenlik-kritik yetkilendirme
// invariyantları. Kapsam: POST/GET/PUT/DELETE yollarındaki admin, ana-admin ve
// "kendi/başkası" erişim kuralları ile token'sız erişimin reddi.
//
// Çalıştırma:
//   cd server && node --test tests/uyeler-yetki.test.js

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./helpers');

let uyeId;       // sıradan üye (admin=0)
let yoneticiId;  // sıradan admin (admin=1, ana_admin=0)
let anaAdminId;  // ana admin (admin=1, ana_admin=1)
let hedefId;     // sıradan üye, erişim hedefi
let silenId;     // sıradan admin, "kendini silme" testi için
let hedefAdminId;// sıradan admin hedefi (admin silinemez testi)

before(() => {
  h.kurulum();
  uyeId = h.kullaniciEkle({ isim: 'Sıradan Üye', kullanici_adi: 'uye', sifre: 'parola123', admin: 0, rol_id: 1 });
  yoneticiId = h.kullaniciEkle({ isim: 'Yönetici', kullanici_adi: 'yonetici', sifre: 'parola123', admin: 1, rol_id: 1 });
  anaAdminId = h.kullaniciEkle({ isim: 'Ana Admin', kullanici_adi: 'anaadmin', sifre: 'parola123', admin: 1, rol_id: 1 });
  h.db.prepare('UPDATE kullanicilar SET ana_admin = 1 WHERE id = ?').run(anaAdminId);
  hedefId = h.kullaniciEkle({ isim: 'Hedef Üye', kullanici_adi: 'hedef', sifre: 'parola123', admin: 0, rol_id: 1 });
  silenId = h.kullaniciEkle({ isim: 'Silen Admin', kullanici_adi: 'silen', sifre: 'parola123', admin: 1, rol_id: 1 });
  hedefAdminId = h.kullaniciEkle({ isim: 'Hedef Admin', kullanici_adi: 'hedefadmin', sifre: 'parola123', admin: 1, rol_id: 1 });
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

const JSON_BASLIK = { 'Content-Type': 'application/json' };

describe('POST /api/uyeler — oluşturma yetkisi', () => {
  it('admin olmayan kullanıcı 403 alır (adminMiddleware)', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/uyeler', {
        method: 'POST',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('uye')) },
        body: JSON.stringify({ isim: 'Yeni', kullanici_adi: 'yeni1', sifre: 'parola123', rol_id: 1 }),
      });
      assert.equal(response.status, 403);
    });
  });

  it('sıradan admin admin:1 ile üye oluşturamaz (ana admin gerekir)', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/uyeler', {
        method: 'POST',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('yonetici')) },
        body: JSON.stringify({ isim: 'Yeni Admin', kullanici_adi: 'yeniadmin', sifre: 'parola123', rol_id: 1, admin: 1 }),
      });
      assert.equal(response.status, 403);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /ana admin/i);
    });
  });

  it('admin, var olan kullanıcı adıyla 400 ("zaten alınmış") alır', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/uyeler', {
        method: 'POST',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('yonetici')) },
        body: JSON.stringify({ isim: 'Çift', kullanici_adi: 'hedef', sifre: 'parola123', rol_id: 1 }),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /zaten alınmış/i);
    });
  });

  it('sıradan admin SMU haritasını şifresiz atayamaz', async () => {
    await sunucuylaCalis(async (server) => {
      process.env.SMU_HARITA_ATAMA_SIFRESI = 'smu-test';
      const response = await h.istek(server, '/api/uyeler', {
        method: 'POST',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('yonetici')) },
        body: JSON.stringify({ isim: 'SMU Üye', kullanici_adi: 'smu-uye-1', sifre: 'parola123', rol_id: 1, haritalar: ['smu_harita.json'] }),
      });
      assert.equal(response.status, 403);
    });
  });

  it('sıradan admin SMU haritasını şifreyle atar', async () => {
    await sunucuylaCalis(async (server) => {
      process.env.SMU_HARITA_ATAMA_SIFRESI = 'smu-test';
      const response = await h.istek(server, '/api/uyeler', {
        method: 'POST',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('yonetici')) },
        body: JSON.stringify({
          isim: 'SMU Üye 2',
          kullanici_adi: 'smu-uye-2',
          sifre: 'parola123',
          rol_id: 1,
          haritalar: ['smu_harita.json'],
          smu_harita_sifre: 'smu-test',
        }),
      });
      assert.equal(response.status, 201);
    });
  });

  it('ana admin SMU haritasını şifresiz atar', async () => {
    await sunucuylaCalis(async (server) => {
      process.env.SMU_HARITA_ATAMA_SIFRESI = 'smu-test';
      const response = await h.istek(server, '/api/uyeler', {
        method: 'POST',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('anaadmin')) },
        body: JSON.stringify({ isim: 'SMU Üye 3', kullanici_adi: 'smu-uye-3', sifre: 'parola123', rol_id: 1, haritalar: ['smu_harita.json'] }),
      });
      assert.equal(response.status, 201);
    });
  });
});

describe('GET /api/uyeler — son giriş bilgisi', () => {
  it('sıradan admin üye listesinde son_giris alanını görmez', async () => {
    await sunucuylaCalis(async (server) => {
      h.db.prepare("UPDATE kullanicilar SET son_giris = datetime('now') WHERE id = ?").run(hedefId);

      const response = await h.istek(server, '/api/uyeler', {
        headers: h.authHeader(tokenUret('yonetici')),
      });
      assert.equal(response.status, 200);
      const liste = await h.jsonYanit(response);
      const hedef = liste.find((u) => u.id === hedefId);
      assert.ok(hedef);
      assert.equal(Object.prototype.hasOwnProperty.call(hedef, 'son_giris'), false);
    });
  });

  it('ana admin üye listesinde son_giris alanını görür', async () => {
    await sunucuylaCalis(async (server) => {
      h.db.prepare("UPDATE kullanicilar SET son_giris = datetime('now') WHERE id = ?").run(hedefId);

      const response = await h.istek(server, '/api/uyeler', {
        headers: h.authHeader(tokenUret('anaadmin')),
      });
      assert.equal(response.status, 200);
      const liste = await h.jsonYanit(response);
      const hedef = liste.find((u) => u.id === hedefId);
      assert.ok(hedef);
      assert.ok(hedef.son_giris);
    });
  });
});

describe('GET /api/uyeler/:id — görüntüleme yetkisi', () => {
  it('non-admin başkasının kaydını görmeye çalışırsa 403', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${hedefId}`, {
        headers: h.authHeader(tokenUret('uye')),
      });
      assert.equal(response.status, 403);
    });
  });

  it('non-admin kendi kaydını görürse 200', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${uyeId}`, {
        headers: h.authHeader(tokenUret('uye')),
      });
      assert.equal(response.status, 200);
      const body = await h.jsonYanit(response);
      assert.equal(body.id, uyeId);
    });
  });
});

describe('PUT /api/uyeler/:id — düzenleme yetkisi', () => {
  it('non-admin başkasını düzenlemeye çalışırsa 403', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${hedefId}`, {
        method: 'PUT',
        headers: { ...JSON_BASLIK, ...h.authHeader(tokenUret('uye')) },
        body: JSON.stringify({ isim: 'Ele Geçirildi' }),
      });
      assert.equal(response.status, 403);
    });
  });
});

describe('DELETE /api/uyeler/:id — silme kuralları', () => {
  it('admin kendi hesabını silemez (400)', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${silenId}`, {
        method: 'DELETE',
        headers: h.authHeader(tokenUret('silen')),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /Kendi hesabını silemezsin/i);
    });
  });

  it('admin, hedef de admin ise silemez (400)', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${hedefAdminId}`, {
        method: 'DELETE',
        headers: h.authHeader(tokenUret('yonetici')),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /Admin kullanıcılar silinemez/i);
    });
  });
});

describe('token kontrolü', () => {
  it('korumalı endpoint\'e token\'sız erişim 401', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${uyeId}`);
      assert.equal(response.status, 401);
    });
  });
});
