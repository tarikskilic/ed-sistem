const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Test Admin', kullanici_adi: 'testadmin', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({
    isim: 'Test Uye',
    kullanici_adi: 'testuye',
    sifre: 'uye1234',
    rol_id: rolId,
  });
});

after(() => h.temizlik());

describe('gorevler API', () => {
  it('admin görev oluşturur, üye durum günceller', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('testuye').id;

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'testadmin', 'test1234');
      const uye = await h.girisYap(server, 'testuye', 'uye1234');

      const olustur = await h.istek(server, '/api/gorevler', {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: 'Test Gorev', atanan_ids: [uyeId] }),
      });
      assert.equal(olustur.status, 201);
      const gorevData = await h.jsonYanit(olustur);
      const gorevId = gorevData.gorevler[0].id;

      const uyeListe = await h.istek(server, '/api/gorevler', { headers: h.authHeader(uye.token) });
      assert.equal(uyeListe.status, 200);
      const gorevler = await h.jsonYanit(uyeListe);
      assert.equal(gorevler.length, 1);
      assert.equal(gorevler[0].baslik, 'Test Gorev');

      const durumGuncelle = await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      assert.equal(durumGuncelle.status, 200);

      const kontrol = h.db.prepare('SELECT durum FROM gorevler WHERE id = ?').get(gorevId);
      assert.equal(kontrol.durum, 'tamamlandi');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('üye başkasına görev atayamaz', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'testuye', 'uye1234');
      const response = await h.istek(server, '/api/gorevler', {
        method: 'POST',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: 'Yetkisiz', atanan_ids: [1] }),
      });
      assert.equal(response.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('harita API', () => {
  it('üye konu ilerlemesini günceller', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'testuye', 'uye1234');
      const harita = await h.istek(server, '/api/harita', { headers: h.authHeader(uye.token) });
      assert.equal(harita.status, 200);
      const icerik = await h.jsonYanit(harita);
      const konuId = icerik.fazlar[0].konular[0].id;

      const guncelle = await h.istek(server, `/api/harita/konu/${konuId}/tamamla`, {
        method: 'POST',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      assert.equal(guncelle.status, 200);

      const kayit = h.db.prepare(`
        SELECT durum FROM konu_ilerlemesi WHERE kullanici_id = ? AND konu_id = ?
      `).get(uye.kullanici.id, konuId);
      assert.equal(kayit.durum, 'tamamlandi');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('ortak egitim API', () => {
  it('konu tamamlama ve geri alma', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'testuye', 'uye1234');

      const liste = await h.istek(server, '/api/ortak-egitim', { headers: h.authHeader(uye.token) });
      assert.equal(liste.status, 200);
      const veri = await h.jsonYanit(liste);
      assert.equal(veri.toplam, 6);
      assert.equal(veri.tamamlanan, 0);

      const tamamla = await h.istek(server, '/api/ortak-egitim/konu/ok1/tamamla', {
        method: 'POST',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ tamamlandi: true }),
      });
      assert.equal(tamamla.status, 200);

      const kontrol = await h.istek(server, '/api/ortak-egitim', { headers: h.authHeader(uye.token) });
      const guncel = await h.jsonYanit(kontrol);
      assert.equal(guncel.tamamlanan, 1);
      assert.equal(guncel.konular.find((k) => k.id === 'ok1').durum, 'tamamlandi');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
