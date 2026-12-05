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

describe('gruplar API', () => {
  it('admin POST /api/gruplar ile grup oluşturur', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'testadmin', 'test1234');
      const response = await h.istek(server, '/api/gruplar', {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Test Grubu', aciklama: 'Entegrasyon testi' }),
      });
      assert.equal(response.status, 201);
      const grup = await h.jsonYanit(response);
      assert.equal(grup.isim, 'Test Grubu');
      assert.equal(grup.aciklama, 'Entegrasyon testi');
      assert.equal(grup.uye_sayisi, 0);

      const kayit = h.db.prepare('SELECT isim FROM gruplar WHERE id = ?').get(grup.id);
      assert.equal(kayit.isim, 'Test Grubu');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('admin POST /api/gruplar/:id/uyeler ile mentor ekler', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('testuye').id;

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'testadmin', 'test1234');

      const olustur = await h.istek(server, '/api/gruplar', {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Mentor Grubu' }),
      });
      assert.equal(olustur.status, 201);
      const { id: grupId } = await h.jsonYanit(olustur);

      const ekle = await h.istek(server, `/api/gruplar/${grupId}/uyeler`, {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ kullanici_id: uyeId, grup_rolu: 'mentor' }),
      });
      assert.equal(ekle.status, 201);

      const uyelik = h.db.prepare(`
        SELECT grup_rolu FROM grup_uyelikleri WHERE grup_id = ? AND kullanici_id = ?
      `).get(grupId, uyeId);
      assert.equal(uyelik.grup_rolu, 'mentor');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('üye GET /api/gruplar yalnızca kendi gruplarını görür', async () => {
    const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
    const uyeId = h.kullaniciEkle({
      isim: 'Liste Uye',
      kullanici_adi: 'listeuve',
      sifre: 'liste1234',
      rol_id: rolId,
    });

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'testadmin', 'test1234');
      const uye = await h.girisYap(server, 'listeuve', 'liste1234');

      const g1 = await h.istek(server, '/api/gruplar', {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Uye Grubu A' }),
      });
      const g2 = await h.istek(server, '/api/gruplar', {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Uye Grubu B' }),
      });
      const grupA = await h.jsonYanit(g1);
      const grupB = await h.jsonYanit(g2);

      await h.istek(server, `/api/gruplar/${grupA.id}/uyeler`, {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ kullanici_id: uyeId, grup_rolu: 'uye' }),
      });

      const liste = await h.istek(server, '/api/gruplar', { headers: h.authHeader(uye.token) });
      assert.equal(liste.status, 200);
      const gruplar = await h.jsonYanit(liste);
      assert.equal(gruplar.length, 1);
      assert.equal(gruplar[0].isim, 'Uye Grubu A');
      assert.ok(!gruplar.some((g) => g.id === grupB.id));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('üye POST /api/gruplar yapamaz (403)', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'testuye', 'uye1234');
      const response = await h.istek(server, '/api/gruplar', {
        method: 'POST',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Yetkisiz Grup' }),
      });
      assert.equal(response.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('admin Genel Ekip grubunu silemez (400)', async () => {
    const genelId = h.db.prepare("SELECT id FROM gruplar WHERE isim = 'Genel Ekip' AND aktif = 1").get().id;

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'testadmin', 'test1234');
      const response = await h.istek(server, `/api/gruplar/${genelId}`, {
        method: 'DELETE',
        headers: h.authHeader(admin.token),
      });
      assert.equal(response.status, 400);
      const body = await h.jsonYanit(response);
      assert.match(body.hata, /silinemez/i);

      const halaAktif = h.db.prepare('SELECT aktif FROM gruplar WHERE id = ?').get(genelId);
      assert.equal(halaAktif.aktif, 1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('grup lideri PUT /api/gruplar/:id ile grubu günceller', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('testuye').id;

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'testadmin', 'test1234');

      const olustur = await h.istek(server, '/api/gruplar', {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Lider Grubu' }),
      });
      const { id: grupId } = await h.jsonYanit(olustur);

      await h.istek(server, `/api/gruplar/${grupId}/uyeler`, {
        method: 'POST',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ kullanici_id: uyeId, grup_rolu: 'uye' }),
      });

      h.db.prepare(`
        UPDATE grup_uyelikleri SET grup_rolu = 'lider' WHERE grup_id = ? AND kullanici_id = ?
      `).run(grupId, uyeId);

      const uye = await h.girisYap(server, 'testuye', 'uye1234');
      const guncelle = await h.istek(server, `/api/gruplar/${grupId}`, {
        method: 'PUT',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ isim: 'Lider Grubu Guncel' }),
      });
      assert.equal(guncelle.status, 200);
      const grup = await h.jsonYanit(guncelle);
      assert.equal(grup.isim, 'Lider Grubu Guncel');

      const kayit = h.db.prepare('SELECT isim FROM gruplar WHERE id = ?').get(grupId);
      assert.equal(kayit.isim, 'Lider Grubu Guncel');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
