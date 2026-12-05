const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Log Admin', kullanici_adi: 'logadmin', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({ isim: 'Log Uye', kullanici_adi: 'loguye', sifre: 'uye1234', rol_id: rolId });
});

after(() => h.temizlik());

// Yardımcı: admin girişi yapıp bir üyeye görev oluşturur, gorevId döner.
async function gorevOlustur(server, adminToken, atananId, baslik = 'Log Gorev') {
  const res = await h.istek(server, '/api/gorevler', {
    method: 'POST',
    headers: { ...h.authHeader(adminToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({ baslik, atanan_ids: [atananId] }),
  });
  const data = await h.jsonYanit(res);
  return data.gorevler[0].id;
}

describe('gorev tamamlanma_tarihi', () => {
  it('tamamlandi durumunda tamamlanma_tarihi dolar, geri alinca NULL olur', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('loguye').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'logadmin', 'test1234');
      const gorevId = await gorevOlustur(server, admin.token, uyeId);

      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      let kayit = h.db.prepare('SELECT durum, tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.equal(kayit.durum, 'tamamlandi');
      assert.ok(kayit.tamamlanma_tarihi, 'tamamlanma_tarihi dolu olmali');

      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'devam' }),
      });
      kayit = h.db.prepare('SELECT durum, tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.equal(kayit.durum, 'devam');
      assert.equal(kayit.tamamlanma_tarihi, null, 'geri alinca tamamlanma_tarihi NULL olmali');

      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      kayit = h.db.prepare('SELECT tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.ok(kayit.tamamlanma_tarihi, 'tekrar tamamlaninca tarih yine dolmali');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
