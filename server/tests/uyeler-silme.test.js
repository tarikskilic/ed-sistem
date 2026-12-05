// Üye silme akışının (DELETE /api/uyeler/:id) bağlı kayıtları temizlemesi /
// sahipliği boşaltması gereken durumlar. Regresyon: FK kısıtı (foreign_keys=ON)
// nedeniyle yorum/kaynak/yardım/grup kaydı olan bir üye silinemiyordu (500).
//
// Çalıştırma:
//   cd server && node --test tests/uyeler-silme.test.js

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./helpers');

let yoneticiId; // silme işlemini yapan admin
let hedefId;    // silinecek sıradan üye (bağlı kayıtları olan)

before(() => {
  h.kurulum();
  yoneticiId = h.kullaniciEkle({ isim: 'Yönetici', kullanici_adi: 'yonetici', sifre: 'parola123', admin: 1, rol_id: 1 });
  hedefId = h.kullaniciEkle({ isim: 'Hedef Üye', kullanici_adi: 'hedef', sifre: 'parola123', admin: 0, rol_id: 1 });

  // Hedef üyeye, silmeyi FK kısıtıyla bloklayacak bağlı kayıtlar ekle.
  h.db.prepare(`INSERT INTO yorumlar (kullanici_id, kaynak_turu, kaynak_id, icerik) VALUES (?, 'pano_notu', 1, 'merhaba')`).run(hedefId);
  h.db.prepare(`INSERT INTO kaynaklar (ekleyen_id, baslik, url) VALUES (?, 'PDF', 'http://x/y.pdf')`).run(hedefId);
  h.db.prepare(`INSERT INTO yardim_talepleri (isteyen_id, konu_baslik) VALUES (?, 'Yardım')`).run(hedefId);
  h.db.prepare(`INSERT INTO gruplar (isim, olusturan_id) VALUES ('Hedefin Grubu', ?)`).run(hedefId);
  h.db.prepare(`INSERT INTO duyurular (admin_id, icerik) VALUES (?, 'duyuru')`).run(hedefId);
  // Hedefin yardımcı olduğu, başka birinin açtığı talep — yardimci_id boşalmalı, talep kalmalı.
  h.db.prepare(`INSERT INTO yardim_talepleri (isteyen_id, yardimci_id, konu_baslik) VALUES (?, ?, 'Başkasının talebi')`).run(yoneticiId, hedefId);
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

describe('DELETE /api/uyeler/:id — bağlı kayıtları olan üye', () => {
  it('yorum/kaynak/yardım/grup kaydı olan üye silinebilir (200)', async () => {
    await sunucuylaCalis(async (server) => {
      const response = await h.istek(server, `/api/uyeler/${hedefId}`, {
        method: 'DELETE',
        headers: h.authHeader(tokenUret('yonetici')),
      });
      assert.equal(response.status, 200);

      // Kullanıcı ve kişisel içeriği gitmeli.
      assert.equal(h.db.prepare('SELECT 1 FROM kullanicilar WHERE id = ?').get(hedefId), undefined);
      assert.equal(h.db.prepare('SELECT COUNT(*) c FROM yorumlar WHERE kullanici_id = ?').get(hedefId).c, 0);
      assert.equal(h.db.prepare('SELECT COUNT(*) c FROM kaynaklar WHERE ekleyen_id = ?').get(hedefId).c, 0);
      assert.equal(h.db.prepare('SELECT COUNT(*) c FROM yardim_talepleri WHERE isteyen_id = ?').get(hedefId).c, 0);

      // Paylaşılan yapı korunmalı, sahiplik boşalmalı.
      const grup = h.db.prepare(`SELECT olusturan_id FROM gruplar WHERE isim = 'Hedefin Grubu'`).get();
      assert.equal(grup.olusturan_id, null);
      const baskaTalep = h.db.prepare(`SELECT yardimci_id FROM yardim_talepleri WHERE isteyen_id = ?`).get(yoneticiId);
      assert.equal(baskaTalep.yardimci_id, null);
    });
  });
});
