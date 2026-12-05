const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let adminId;
let uyeId;
let liderId;
let grupId;

before(() => {
  h.kurulum();
  adminId = h.kullaniciEkle({ isim: 'Faz2 Admin', kullanici_adi: 'faz2admin', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  uyeId = h.kullaniciEkle({
    isim: 'Faz2 Uye',
    kullanici_adi: 'faz2uye',
    sifre: 'uye1234',
    rol_id: rolId,
  });
  liderId = h.kullaniciEkle({
    isim: 'Faz2 Lider',
    kullanici_adi: 'faz2lider',
    sifre: 'lider1234',
    rol_id: rolId,
  });

  const grup = h.db.prepare(`
    INSERT INTO gruplar (isim, aciklama, renk, olusturan_id, aktif)
    VALUES ('Faz2 Grubu', 'test', '#185FA5', ?, 1)
  `).run(adminId);
  grupId = grup.lastInsertRowid;

  for (const [kid, rol] of [[uyeId, 'uye'], [liderId, 'lider']]) {
    h.db.prepare(`
      INSERT INTO grup_uyelikleri (grup_id, kullanici_id, grup_rolu, birincil)
      VALUES (?, ?, ?, 1)
    `).run(grupId, kid, rol);
  }
});

after(() => h.temizlik());

describe('grup kapsamli Faz 2', () => {
  it('GET /api/duyurular/aktif global ve grup döner', async () => {
    h.db.prepare(`
      INSERT INTO duyurular (admin_id, icerik, aktif, grup_id) VALUES (?, 'Genel mesaj', 1, NULL)
    `).run(adminId);
    h.db.prepare(`
      INSERT INTO duyurular (admin_id, icerik, aktif, grup_id) VALUES (?, 'Grup mesaji', 1, ?)
    `).run(liderId, grupId);

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'faz2uye', 'uye1234');
      const response = await h.istek(server, '/api/duyurular/aktif', { headers: h.authHeader(uye.token) });
      assert.equal(response.status, 200);
      const body = await h.jsonYanit(response);
      assert.equal(body.global.icerik, 'Genel mesaj');
      assert.equal(body.grup.icerik, 'Grup mesaji');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('grup lideri grup görevi oluşturur', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const lider = await h.girisYap(server, 'faz2lider', 'lider1234');
      const response = await h.istek(server, '/api/gorevler', {
        method: 'POST',
        headers: { ...h.authHeader(lider.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baslik: 'Grup Gorevi',
          grup_id: grupId,
          atanan_ids: [uyeId],
        }),
      });
      assert.equal(response.status, 201);
      const body = await h.jsonYanit(response);
      assert.equal(body.gorevler[0].atanan_id, uyeId);

      const kayit = h.db.prepare('SELECT grup_id FROM gorevler WHERE baslik = ?').get('Grup Gorevi');
      assert.equal(kayit.grup_id, grupId);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('grup lideri grup duyurusu yayınlar', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const lider = await h.girisYap(server, 'faz2lider', 'lider1234');
      const response = await h.istek(server, '/api/duyurular', {
        method: 'POST',
        headers: { ...h.authHeader(lider.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ icerik: 'Lider duyurusu', grup_id: grupId }),
      });
      assert.equal(response.status, 201);
      const duyuru = await h.jsonYanit(response);
      assert.equal(duyuru.grup_id, grupId);
      assert.equal(duyuru.aktif, 1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GET /api/harita/ilerleme/ekip?grup_id= yalnızca grup üyelerini döner', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'faz2uye', 'uye1234');
      const response = await h.istek(server, `/api/harita/ilerleme/ekip?grup_id=${grupId}`, {
        headers: h.authHeader(uye.token),
      });
      assert.equal(response.status, 200);
      const ekip = await h.jsonYanit(response);
      const ids = ekip.map((u) => u.id);
      assert.ok(ids.includes(uyeId));
      assert.ok(ids.includes(liderId));
      assert.ok(!ids.includes(adminId));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GET /api/grubum lider dashboard döner', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const lider = await h.girisYap(server, 'faz2lider', 'lider1234');
      const response = await h.istek(server, '/api/grubum', { headers: h.authHeader(lider.token) });
      assert.equal(response.status, 200);
      const body = await h.jsonYanit(response);
      assert.equal(body.length, 1);
      assert.equal(body[0].isim, 'Faz2 Grubu');
      assert.ok(body[0].uye_sayisi >= 2);
      assert.ok(body[0].gorev_istatistik);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('üye GET /api/grubum alamaz (403)', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'faz2uye', 'uye1234');
      const response = await h.istek(server, '/api/grubum', { headers: h.authHeader(uye.token) });
      assert.equal(response.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('yardım bildirimi birincil gruba gider', async () => {
    h.db.prepare('DELETE FROM bildirimler').run();

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'faz2uye', 'uye1234');
      const response = await h.istek(server, '/api/yardim', {
        method: 'POST',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ konu_baslik: 'Test konu', aciklama: 'takıldım' }),
      });
      assert.equal(response.status, 201);

      const bildirimler = h.db.prepare('SELECT kullanici_id FROM bildirimler').all();
      const aliciIds = bildirimler.map((b) => b.kullanici_id);
      assert.ok(aliciIds.includes(liderId));
      assert.ok(!aliciIds.includes(adminId));
      assert.ok(!aliciIds.includes(uyeId));
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
