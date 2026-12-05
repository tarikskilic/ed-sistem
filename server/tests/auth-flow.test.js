// Kimlik doğrulama / yetkilendirme akışının güvenlik-kritik yolları.
// Kapsam: giriş hata yolları, authMiddleware koruması, admin/ana-admin yetki
// kontrolü, şifre değiştirme kuralları ve giriş rate-limit'i.

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Ali Üye', kullanici_adi: 'uye', sifre: 'parola123', admin: 0 });
  h.kullaniciEkle({ isim: 'Yönetici', kullanici_adi: 'yonetici', sifre: 'parola123', admin: 1 });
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

describe('giriş hata yolları', () => {
  it('kullanıcı adı/şifre eksikse 400 döner', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/giris', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kullanici_adi: 'uye' }),
      });
      assert.equal(response.status, 400);
    });
  });

  it('olmayan kullanıcı için 401 döner', async () => {
    await sunucuylaCalis(async (server) => {
      const { response } = await h.girisYap(server, 'yok', 'parola123');
      assert.equal(response.status, 401);
    });
  });

  it('yanlış şifre için 401 döner ve token sızdırmaz', async () => {
    await sunucuylaCalis(async (server) => {
      const { response, token } = await h.girisYap(server, 'uye', 'yanlis');
      assert.equal(response.status, 401);
      assert.equal(token, undefined);
    });
  });

  it('pasif (aktif=0) hesap doğru şifreyle bile giriş yapamaz', async () => {
    h.db.prepare('UPDATE kullanicilar SET aktif = 0 WHERE kullanici_adi = ?').run('uye');
    try {
      await sunucuylaCalis(async (server) => {
        const { response } = await h.girisYap(server, 'uye', 'parola123');
        assert.equal(response.status, 401);
      });
    } finally {
      h.db.prepare('UPDATE kullanicilar SET aktif = 1 WHERE kullanici_adi = ?').run('uye');
    }
  });

  it('başarılı giriş şifre hash sızdırmaz', async () => {
    await sunucuylaCalis(async (server) => {
      const { response } = await h.girisYap(server, 'uye', 'parola123');
      assert.equal(response.status, 200);
      const data = await h.jsonYanit(await h.istek(server, '/api/auth/giris', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kullanici_adi: 'uye', sifre: 'parola123' }),
      }));
      assert.equal(data.kullanici.sifre_hash, undefined);
    });
  });
});

describe('authMiddleware koruması', () => {
  it('Authorization başlığı yoksa 401', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/ben');
      assert.equal(response.status, 401);
    });
  });

  it('bozuk başlık (token yok) 401', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/ben', {
        headers: { Authorization: 'Bearer' },
      });
      assert.equal(response.status, 401);
    });
  });

  it('geçersiz/sahte token 401', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/ben', {
        headers: h.authHeader('sahte.token.degeri'),
      });
      assert.equal(response.status, 401);
    });
  });

  it('yanlış sırla imzalı token 401', async () => {
    const k = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('uye');
    const kotuToken = jwt.sign({ id: k.id }, 'yanlis-sir');
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/ben', { headers: h.authHeader(kotuToken) });
      assert.equal(response.status, 401);
    });
  });

  it('geçerli token ile 200 ve kullanıcı döner', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/ben', { headers: h.authHeader(tokenUret('uye')) });
      assert.equal(response.status, 200);
      const data = await h.jsonYanit(response);
      assert.equal(data.kullanici_adi, 'uye');
      assert.equal(data.sifre_hash, undefined);
    });
  });

  it('geçerli token ama hesap pasifleştirildiyse 401', async () => {
    const token = tokenUret('uye');
    h.db.prepare('UPDATE kullanicilar SET aktif = 0 WHERE kullanici_adi = ?').run('uye');
    try {
      await sunucuylaCalis(async (server) => {
        const response = await h.istek(server, '/api/auth/ben', { headers: h.authHeader(token) });
        assert.equal(response.status, 401);
      });
    } finally {
      h.db.prepare('UPDATE kullanicilar SET aktif = 1 WHERE kullanici_adi = ?').run('uye');
    }
  });
});

describe('admin / ana-admin yetki kontrolü', () => {
  const { adminMiddleware, anaAdminMiddleware } = require('../middleware/auth');

  function sahteCalis(middleware, kullanici) {
    let kod = null;
    let nextCagrildi = false;
    const req = { kullanici };
    const res = {
      status(k) { kod = k; return this; },
      json() { return this; },
    };
    middleware(req, res, () => { nextCagrildi = true; });
    return { kod, nextCagrildi };
  }

  it('adminMiddleware: admin olmayanı 403 ile reddeder', () => {
    const { kod, nextCagrildi } = sahteCalis(adminMiddleware, { admin: 0 });
    assert.equal(kod, 403);
    assert.equal(nextCagrildi, false);
  });

  it('adminMiddleware: admin için next() çağrılır', () => {
    const { kod, nextCagrildi } = sahteCalis(adminMiddleware, { admin: 1 });
    assert.equal(kod, null);
    assert.equal(nextCagrildi, true);
  });

  it('anaAdminMiddleware: sıradan admini 403 ile reddeder', () => {
    const { kod } = sahteCalis(anaAdminMiddleware, { admin: 1, ana_admin: 0, baba_admin: 0 });
    assert.equal(kod, 403);
  });

  it('anaAdminMiddleware: ana_admin için next() çağrılır', () => {
    const { nextCagrildi } = sahteCalis(anaAdminMiddleware, { ana_admin: 1 });
    assert.equal(nextCagrildi, true);
  });
});

describe('şifre değiştirme kuralları', () => {
  it('6 karakterden kısa yeni şifre 400', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/sifre-degistir', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('uye')) },
        body: JSON.stringify({ eski_sifre: 'parola123', yeni_sifre: '123' }),
      });
      assert.equal(response.status, 400);
    });
  });

  it('eski şifre yanlışsa 401', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/sifre-degistir', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('uye')) },
        body: JSON.stringify({ eski_sifre: 'yanlis', yeni_sifre: 'yeniparola' }),
      });
      assert.equal(response.status, 401);
    });
  });

  it('doğru eski şifreyle değişir ve yeni şifre çalışır', async () => {
    h.kullaniciEkle({ isim: 'Değişen', kullanici_adi: 'degisen', sifre: 'eski123', admin: 0 });
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/sifre-degistir', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('degisen')) },
        body: JSON.stringify({ eski_sifre: 'eski123', yeni_sifre: 'yeni12345' }),
      });
      assert.equal(response.status, 200);
    });
    const k = h.db.prepare('SELECT sifre_hash FROM kullanicilar WHERE kullanici_adi = ?').get('degisen');
    assert.equal(bcrypt.compareSync('yeni12345', k.sifre_hash), true);
  });

  it('ilk_giris=1 iken eski şifre olmadan değiştirilebilir', async () => {
    h.kullaniciEkle({ isim: 'İlk', kullanici_adi: 'ilkgiris', sifre: 'baslangic', admin: 0, ilk_giris: 1 });
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, '/api/auth/sifre-degistir', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...h.authHeader(tokenUret('ilkgiris')) },
        body: JSON.stringify({ yeni_sifre: 'kalici123' }),
      });
      assert.equal(response.status, 200);
    });
    const k = h.db.prepare('SELECT ilk_giris FROM kullanicilar WHERE kullanici_adi = ?').get('ilkgiris');
    assert.equal(k.ilk_giris, 0);
  });
});

describe('giriş rate-limit (girisLimiti)', () => {
  it('art arda denemeler sonunda 429 döner', async () => {
    await sunucuylaCalis(async (server) => {
      let gordu429 = false;
      // Limit 10/15dk; bu dosyadaki önceki girişler bucket'ı kısmen doldurmuş
      // olabilir. Dinamik döngü, başlangıç durumundan bağımsız 429'u doğrular.
      for (let i = 0; i < 20; i++) {
        const { response } = await h.girisYap(server, 'yonetici', 'yanlissifre');
        if (response.status === 429) { gordu429 = true; break; }
      }
      assert.equal(gordu429, true);
    });
  });
});
