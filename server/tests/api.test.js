const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Test Admin', kullanici_adi: 'testadmin', sifre: 'test1234', admin: 1 });
});

after(() => h.temizlik());

describe('auth API', () => {
  it('POST /api/auth/giris başarılı giriş token döner', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const { response, token, kullanici } = await h.girisYap(server, 'testadmin', 'test1234');
      assert.equal(response.status, 200);
      assert.ok(token);
      assert.equal(kullanici.kullanici_adi, 'testadmin');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  // NOT: İlk giriş veri erişim kilidi kaldırıldı (commit "Ilk giris veri erisim
  // kilidini kaldir"). ilk_giris=1 kullanıcı artık korumalı endpoint'lere erişebilir;
  // parola değiştirme zorunluluğu yalnızca UI yönlendirmesiyle sağlanıyor.
  it('ilk_giris=1 iken korumalı endpoint artık erişilebilir (kilit kaldırıldı)', async () => {
    h.db.prepare('UPDATE kullanicilar SET ilk_giris = 1 WHERE kullanici_adi = ?').run('testadmin');
    const kullanici = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('testadmin');
    const token = jwt.sign({ id: kullanici.id }, process.env.JWT_SECRET);

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/api/gorevler', { headers: h.authHeader(token) });
      assert.equal(response.status, 200);
    } finally {
      h.db.prepare('UPDATE kullanicilar SET ilk_giris = 0 WHERE kullanici_adi = ?').run('testadmin');
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('basvuru API', () => {
  it('geçersiz e-postayı reddeder', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/api/basvuru', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Ali', eposta: 'gecersiz', neden: 'test', kvkk_onay: true }),
      });
      assert.equal(response.status, 400);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('KVKK onayı olmadan başvuruyu reddeder', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/api/basvuru', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Ali', eposta: 'ali@test.com', neden: 'test' }),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /KVKK/i);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('uploads auth', () => {
  it('token olmadan /uploads erişimini reddeder', async () => {
    const fs = require('fs');
    const path = require('path');
    const uploadsDir = path.join(__dirname, '..', 'uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    const testFile = path.join(uploadsDir, 'auth-test.txt');
    fs.writeFileSync(testFile, 'secret');

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/uploads/auth-test.txt');
      assert.equal(response.status, 401);
    } finally {
      fs.unlinkSync(testFile);
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
