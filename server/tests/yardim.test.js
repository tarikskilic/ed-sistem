// Yardım talepleri: yorum gizlilik maskeleme + silmede hassas aktivite temizliği.
//
// Regresyon 1: Gizli (isim_gizli) üye bir talebe yorum yazınca adı, talep
//   listesindeki gibi admin-olmayan/başka izleyiciye maskelenmeliydi (sızıyordu).
// Regresyon 2: Talep silinince aktivite temizliği `mesaj LIKE '%başlık%'` ile
//   yapılıyordu; başlığı substring olan başka talebin aktivitesini de siliyordu.
//
// Çalıştırma:
//   cd server && node --test tests/yardim.test.js

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let adminId, gizliId, izleyenId, sahipId;

before(() => {
  h.kurulum();
  adminId = h.kullaniciEkle({ isim: 'Yönetici', kullanici_adi: 'yonetici', sifre: 'parola123', admin: 1 });
  gizliId = h.kullaniciEkle({ isim: 'Gizli Üye', kullanici_adi: 'gizli', sifre: 'parola123' });
  izleyenId = h.kullaniciEkle({ isim: 'İzleyen', kullanici_adi: 'izleyen', sifre: 'parola123' });
  sahipId = h.kullaniciEkle({ isim: 'Sahip', kullanici_adi: 'sahip', sifre: 'parola123' });

  // "gizli" kullanıcısını isim_gizli yap.
  h.db.prepare('UPDATE kullanicilar SET isim_gizli = 1 WHERE id = ?').run(gizliId);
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

function jsonGonder(server, yol, method, token, govde) {
  return h.istek(server, yol, {
    method,
    headers: { 'Content-Type': 'application/json', ...h.authHeader(token) },
    body: govde ? JSON.stringify(govde) : undefined,
  });
}

describe('Yardım — yorum gizlilik maskeleme', () => {
  it('gizli üyenin yorumu admin-olmayan başka izleyiciye maskelenir, admin/kendisine açıktır', async () => {
    await sunucuylaCalis(async (server) => {
      const admin = await h.girisYap(server, 'yonetici', 'parola123');
      const gizli = await h.girisYap(server, 'gizli', 'parola123');
      const izleyen = await h.girisYap(server, 'izleyen', 'parola123');

      // Sahip bir talep açar.
      const talepIns = h.db.prepare(
        `INSERT INTO yardim_talepleri (isteyen_id, konu_baslik, sistem) VALUES (?, 'Takıldım', 'teknofest')`
      ).run(sahipId);
      const talepId = Number(talepIns.lastInsertRowid);

      // Gizli üye yorum yazar (kendi yanıtında maskelenmez).
      const yazRes = await jsonGonder(server, `/api/yardim/${talepId}/yorumlar`, 'POST', gizli.token, { icerik: 'bakıyorum' });
      assert.equal(yazRes.status, 201);
      const yazilan = await h.jsonYanit(yazRes);
      assert.equal(yazilan.isim, 'Gizli Üye'); // yazana açık
      assert.equal(yazilan.isim_gizli, undefined); // sızdırılmayan alan ayıklandı

      // Başka, admin-olmayan izleyici → maskeli.
      const izRes = await jsonGonder(server, `/api/yardim/${talepId}/yorumlar`, 'GET', izleyen.token);
      const izYorum = (await h.jsonYanit(izRes))[0];
      assert.equal(izYorum.isim, null);
      assert.equal(izYorum.profil_foto, null);
      assert.equal(izYorum.isim_gizli, undefined);

      // Admin → açık.
      const adRes = await jsonGonder(server, `/api/yardim/${talepId}/yorumlar`, 'GET', admin.token);
      const adYorum = (await h.jsonYanit(adRes))[0];
      assert.equal(adYorum.isim, 'Gizli Üye');

      // Gizli üyenin kendisi → açık.
      const gzRes = await jsonGonder(server, `/api/yardim/${talepId}/yorumlar`, 'GET', gizli.token);
      const gzYorum = (await h.jsonYanit(gzRes))[0];
      assert.equal(gzYorum.isim, 'Gizli Üye');
    });
  });
});

describe('Yardım — silmede hassas aktivite temizliği', () => {
  it('başlığı substring olan başka talebin aktivitesini silmez', async () => {
    await sunucuylaCalis(async (server) => {
      const sahip = await h.girisYap(server, 'sahip', 'parola123');

      // İki talep: "KTR" başlığı "KTR Şablonu" başlığının substring'i.
      const t1 = await jsonGonder(server, '/api/yardim', 'POST', sahip.token, { konu_baslik: 'KTR', aciklama: 'takıldım' });
      const t2 = await jsonGonder(server, '/api/yardim', 'POST', sahip.token, { konu_baslik: 'KTR Şablonu', aciklama: 'takıldım' });
      const talep1 = await h.jsonYanit(t1);
      await h.jsonYanit(t2);

      // İki aktivite oluşmuş olmalı.
      const oncesi = h.db.prepare(`SELECT COUNT(*) c FROM aktiviteler WHERE tip = 'yardim' AND kullanici_id = ?`).get(sahipId).c;
      assert.equal(oncesi, 2);

      // "KTR" talebini sil → yalnızca onun aktivitesi gitmeli.
      const silRes = await jsonGonder(server, `/api/yardim/${talep1.id}`, 'DELETE', sahip.token);
      assert.equal(silRes.status, 200);

      const kalanlar = h.db.prepare(
        `SELECT mesaj FROM aktiviteler WHERE tip = 'yardim' AND kullanici_id = ?`
      ).all(sahipId).map((r) => r.mesaj);
      assert.equal(kalanlar.length, 1);
      assert.match(kalanlar[0], /KTR Şablonu$/); // "KTR Şablonu" aktivitesi korunmuş
    });
  });
});

describe('Yardım — talep açma kuralları (açıklama + mükerrer)', () => {
  it('açıklama boşsa 400 döner', async () => {
    await sunucuylaCalis(async (server) => {
      const sahip = await h.girisYap(server, 'sahip', 'parola123');
      const res = await jsonGonder(server, '/api/yardim', 'POST', sahip.token, { konu_baslik: 'Konu', aciklama: '   ' });
      assert.equal(res.status, 400);
    });
  });

  it('aynı konu için açık talep varken ikinci kez 409 döner, kapandıktan sonra tekrar açılır', async () => {
    await sunucuylaCalis(async (server) => {
      const sahip = await h.girisYap(server, 'sahip', 'parola123');
      const govde = { konu_id: 'konu-42', konu_baslik: 'Faz görevi', aciklama: 'kuruluma takıldım' };

      const ilk = await jsonGonder(server, '/api/yardim', 'POST', sahip.token, govde);
      assert.equal(ilk.status, 201);
      const ilkTalep = await h.jsonYanit(ilk);

      // Aynı konu, hâlâ açık → 409.
      const ikinci = await jsonGonder(server, '/api/yardim', 'POST', sahip.token, govde);
      assert.equal(ikinci.status, 409);

      // Talebi kapat → aynı konu için yeniden açılabilmeli.
      const kapat = await jsonGonder(server, `/api/yardim/${ilkTalep.id}/kapat`, 'PUT', sahip.token);
      assert.equal(kapat.status, 200);

      const ucuncu = await jsonGonder(server, '/api/yardim', 'POST', sahip.token, govde);
      assert.equal(ucuncu.status, 201);
    });
  });
});
