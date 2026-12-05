# Üye Katkı Takvimi (Yeşil Kareler) + Manuel Günlük — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Üyelerin katkısını (tamamlanan görevler ×3, manuel günlükler ×2, diğer aktiviteler ×1) güne göre puanlayıp GitHub tarzı "yeşil kareler" takviminde gösteren ve üyelerin profilinden manuel çalışma günlüğü eklemesini sağlayan özellik.

**Architecture:** Veri okuma anında türetilir (yeni puan tablosu yok). Manuel günlükler yeni `uye_gunlukleri` tablosunda tutulur; görev tamamlama tarihi `gorevler.tamamlanma_tarihi` kolonundan alınır; diğer katkılar mevcut `aktiviteler` tablosundan deny-list ile çekilir. Bir helper üç kaynağı `date(tarih,'+3 hours')` (Türkiye kalıcı UTC+3) ile güne gruplar. Backend Express 5 + better-sqlite3 (senkron, CommonJS, Türkçe adlar); frontend React (CRA).

**Tech Stack:** Node.js/Express 5, better-sqlite3, JWT auth, React, Tailwind, `node:test` (backend), @testing-library/react (frontend).

**Referans spec:** `docs/superpowers/specs/2026-06-12-uye-katki-takvimi-design.md`

**Konvansiyonlar (CLAUDE.md):**
- Türkçe değişken/fonksiyon adları, CommonJS, parametreli sorgu, hata `{ hata: '...' }` formatı.
- Tüm sorgular `sistem = req.aktifSistem` ile scope'lu. Testlerde varsayılan sistem `'teknofest'`.
- Testlerde `'admin'` kullanıcı adını TEKRAR EKLEME (seed çakışır) — `lider1`, `uye1` gibi adlar kullan.
- Her test dosyası ayrı process'te izole DB ile çalışır (`tests/helpers.js`).

---

## File Structure

**Backend:**
- `server/db/database.js` (modify) — `uye_gunlukleri` tablosu + `gorevler.tamamlanma_tarihi` migration + index.
- `server/routes/gorevler.js` (modify) — `PUT /:id/durum`'da `tamamlanma_tarihi` doldurma.
- `server/utils/katkiPuani.js` (create) — puan/seviye/takvim hesap helper'ı.
- `server/routes/profil.js` (modify) — katki + günlük CRUD endpoint'leri.
- `server/tests/katki-puani.test.js` (create) — helper birim testi.
- `server/tests/gunluk.test.js` (create) — günlük CRUD + yetki testleri.
- `server/tests/katki-takvimi.test.js` (create) — endpoint + gizli üye testleri.
- `server/tests/gorev-tamamlanma.test.js` (create) — `tamamlanma_tarihi` set/clear testi.

**Frontend:**
- `client/src/components/KatkiTakvimi.js` (create) — yeşil kareler ızgarası.
- `client/src/components/GunlukBolumu.js` (create) — günlük ekleme formu + liste.
- `client/src/pages/Profil.js` (modify) — kendi takvimi + günlük yönetimi.
- `client/src/pages/ProfilGoruntule.js` (modify) — görüntülenen üyenin takvimi + salt-okunur günlük.
- `client/src/components/KatkiTakvimi.test.js` (create) — render smoke testi.

---

## Task 1: DB şeması — `uye_gunlukleri` tablosu + `gorevler.tamamlanma_tarihi` migration

**Files:**
- Modify: `server/db/database.js`
- Test: `server/tests/gorev-tamamlanma.test.js` (Task 2'de yazılır; bu task şema kurar)

- [ ] **Step 1: `uye_gunlukleri` tablosunu şema bloğuna ekle**

`server/db/database.js` içinde `init()`'in ana şema `db.exec(\`...\`)` template literal'ında, `aktiviteler` CREATE TABLE bloğunun hemen ardına şunu ekle:

```sql
    CREATE TABLE IF NOT EXISTS uye_gunlukleri (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      baslik TEXT NOT NULL,
      aciklama TEXT,
      kategori TEXT,
      sistem TEXT,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );
```

- [ ] **Step 2: `gorevler.tamamlanma_tarihi` migration'ını ekle**

`server/db/database.js`, migration bölümünde (aktiviteler PRAGMA migration bloğunun ardına, yaklaşık satır 221'den sonra) şunu ekle:

```js
  const gorevKolonlari = db.prepare("PRAGMA table_info(gorevler)").all().map((kolon) => kolon.name);
  if (!gorevKolonlari.includes('tamamlanma_tarihi')) {
    db.prepare("ALTER TABLE gorevler ADD COLUMN tamamlanma_tarihi DATETIME").run();
  }
```

- [ ] **Step 3: İndeksleri ekle**

`server/db/database.js`, mevcut `CREATE INDEX` satırlarının yanına (örn. `idx_aktiviteler_kaynak` indeksinden sonra) ekle:

```js
  db.exec(`CREATE INDEX IF NOT EXISTS idx_uye_gunlukleri_kullanici ON uye_gunlukleri(kullanici_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_gorevler_tamamlanma ON gorevler(atanan_id, tamamlanma_tarihi)`);
```

- [ ] **Step 4: Şemanın kurulduğunu doğrula**

Run: `cd server && SEED_ADMIN_PASSWORD=test-seed-pass DB_PATH="$(mktemp -d)/t.db" node -e "const d=require('./db/database');d.init();console.log(d.db.prepare(\"PRAGMA table_info(uye_gunlukleri)\").all().map(k=>k.name).join(','));console.log(d.db.prepare(\"PRAGMA table_info(gorevler)\").all().map(k=>k.name).filter(n=>n==='tamamlanma_tarihi').join(','));"`

Expected: İlk satır `id,kullanici_id,baslik,aciklama,kategori,sistem,olusturma_tarihi`; ikinci satır `tamamlanma_tarihi`.

- [ ] **Step 5: Commit**

```bash
git add server/db/database.js
git commit -m "feat: uye_gunlukleri tablosu ve gorevler.tamamlanma_tarihi kolonu eklendi"
```

---

## Task 2: Görev tamamlanınca `tamamlanma_tarihi` doldur (PUT /:id/durum)

**Files:**
- Modify: `server/routes/gorevler.js:165` (UPDATE durum satırı civarı)
- Test: `server/tests/gorev-tamamlanma.test.js`

- [ ] **Step 1: Başarısız testi yaz**

`server/tests/gorev-tamamlanma.test.js`:

```js
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Yonetici', kullanici_adi: 'yonetici1', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({ isim: 'Uye Bir', kullanici_adi: 'uye1', sifre: 'uye1234', rol_id: rolId });
});

after(() => h.temizlik());

describe('gorev tamamlanma_tarihi', () => {
  it('tamamlandi durumunda tarih dolar, geri alininca NULL olur', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('uye1').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const yonetici = await h.girisYap(server, 'yonetici1', 'test1234');
      const uye = await h.girisYap(server, 'uye1', 'uye1234');

      const olustur = await h.istek(server, '/api/gorevler', {
        method: 'POST',
        headers: { ...h.authHeader(yonetici.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: 'Modul yaz', atanan_ids: [uyeId] }),
      });
      const gorevId = (await h.jsonYanit(olustur)).gorevler[0].id;

      // tamamlandi -> tarih dolmali
      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      const dolu = h.db.prepare('SELECT tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.ok(dolu.tamamlanma_tarihi, 'tamamlanma_tarihi dolu olmali');

      // geri al -> NULL olmali
      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(uye.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'devam' }),
      });
      const bos = h.db.prepare('SELECT tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.equal(bos.tamamlanma_tarihi, null, 'geri alinca NULL olmali');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu gör**

Run: `cd server && node --test tests/gorev-tamamlanma.test.js`
Expected: FAIL — `tamamlanma_tarihi` güncellenmediği için ikinci assert (`devam` sonrası NULL) geçer ama ilk assert (`tamamlandi` sonrası dolu) FAIL eder.

- [ ] **Step 3: UPDATE sorgusunu güncelle**

`server/routes/gorevler.js`, mevcut satır 165:

```js
  db.prepare('UPDATE gorevler SET durum = ? WHERE id = ? AND sistem = ?').run(durum, req.params.id, req.aktifSistem);
```

şununla değiştir:

```js
  if (durum === 'tamamlandi') {
    db.prepare("UPDATE gorevler SET durum = ?, tamamlanma_tarihi = CURRENT_TIMESTAMP WHERE id = ? AND sistem = ?")
      .run(durum, req.params.id, req.aktifSistem);
  } else {
    db.prepare("UPDATE gorevler SET durum = ?, tamamlanma_tarihi = NULL WHERE id = ? AND sistem = ?")
      .run(durum, req.params.id, req.aktifSistem);
  }
```

- [ ] **Step 4: Testin geçtiğini gör**

Run: `cd server && node --test tests/gorev-tamamlanma.test.js`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add server/routes/gorevler.js server/tests/gorev-tamamlanma.test.js
git commit -m "feat: gorev tamamlandiginda tamamlanma_tarihi doldurulur, geri alininca temizlenir"
```

---

## Task 3: Puanlama helper'ı — `server/utils/katkiPuani.js`

**Files:**
- Create: `server/utils/katkiPuani.js`
- Test: `server/tests/katki-puani.test.js`

- [ ] **Step 1: Başarısız testi yaz**

`server/tests/katki-puani.test.js`:

```js
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { katkiTakvimiHesapla, seviyeHesapla } = require('../utils/katkiPuani');

const SISTEM = 'teknofest';

before(() => {
  h.kurulum();
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({ isim: 'Uye Bir', kullanici_adi: 'uye1', sifre: 'uye1234', rol_id: rolId });
});

after(() => h.temizlik());

describe('seviyeHesapla', () => {
  it('puani dogru seviyeye eler', () => {
    assert.equal(seviyeHesapla(0), 0);
    assert.equal(seviyeHesapla(2), 1);
    assert.equal(seviyeHesapla(3), 2);
    assert.equal(seviyeHesapla(5), 2);
    assert.equal(seviyeHesapla(6), 3);
    assert.equal(seviyeHesapla(9), 3);
    assert.equal(seviyeHesapla(10), 4);
    assert.equal(seviyeHesapla(99), 4);
  });
});

describe('katkiTakvimiHesapla', () => {
  it('gorev x3 + gunluk x2 + aktivite x1 toplar, gorev_durum/gorev_atandi saymaz', () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('uye1').id;

    // 1 tamamlanmis gorev (bugun) -> 3 puan
    h.db.prepare(`INSERT INTO gorevler (baslik, atanan_id, durum, tamamlanma_tarihi, sistem)
                  VALUES (?, ?, 'tamamlandi', CURRENT_TIMESTAMP, ?)`).run('G1', uyeId, SISTEM);
    // tamamlanmamis gorev -> sayilmamali
    h.db.prepare(`INSERT INTO gorevler (baslik, atanan_id, durum, sistem)
                  VALUES (?, ?, 'devam', ?)`).run('G2', uyeId, SISTEM);
    // 2 gunluk (bugun) -> 4 puan
    const gun = h.db.prepare(`INSERT INTO uye_gunlukleri (kullanici_id, baslik, sistem) VALUES (?, ?, ?)`);
    gun.run(uyeId, 'N1', SISTEM);
    gun.run(uyeId, 'N2', SISTEM);
    // 1 sayilan aktivite (pano) -> 1 puan
    h.db.prepare(`INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, 'pano', 'x', ?)`).run(uyeId, SISTEM);
    // sayilmamasi gerekenler
    h.db.prepare(`INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, 'gorev_durum', 'x', ?)`).run(uyeId, SISTEM);
    h.db.prepare(`INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, 'gorev_atandi', 'x', ?)`).run(uyeId, SISTEM);

    const { gunler, ozet } = katkiTakvimiHesapla({ kullaniciId: uyeId, sistem: SISTEM, db: h.db });

    assert.equal(gunler.length, 371, '53 hafta = 371 gun');
    const bugun = gunler[gunler.length - 1];
    assert.equal(bugun.puan, 8, '3 + 4 + 1 = 8');
    assert.equal(bugun.seviye, 3);
    assert.equal(ozet.toplam_puan, 8);
    assert.equal(ozet.toplam_gun, 1);
    assert.equal(ozet.mevcut_seri, 1);
    assert.equal(ozet.en_uzun_seri, 1);
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu gör**

Run: `cd server && node --test tests/katki-puani.test.js`
Expected: FAIL — `Cannot find module '../utils/katkiPuani'`.

- [ ] **Step 3: Helper'ı yaz**

`server/utils/katkiPuani.js`:

```js
// Üye katkı takvimi (GitHub "yeşil kareler" benzeri) puan hesaplaması.
// Üç kaynağı güne göre gruplar: tamamlanan görevler (×3), manuel günlükler (×2),
// diğer aktiviteler (×1). Gün gruplaması Türkiye saatine (kalıcı UTC+3) göredir.

const KATKI_AGIRLIK = { GOREV_TAMAMLAMA: 3, MANUEL_GUNLUK: 2, AKTIVITE: 1 };
const GUN_OFFSET = '+3 hours'; // Türkiye 2016'dan beri kalıcı UTC+3 (yaz saati yok)
const PENCERE_GUN = 371;       // 53 hafta

// Günlük toplam puanı 0..4 yoğunluk seviyesine eşler.
function seviyeHesapla(puan) {
  if (puan <= 0) return 0;
  if (puan <= 2) return 1;
  if (puan <= 5) return 2;
  if (puan <= 9) return 3;
  return 4;
}

// { gunler: [{ tarih, puan, seviye }], ozet: { toplam_puan, toplam_gun, mevcut_seri, en_uzun_seri } }
function katkiTakvimiHesapla({ kullaniciId, sistem, db }) {
  const puanlar = new Map();
  const ekle = (gun, p) => { if (gun) puanlar.set(gun, (puanlar.get(gun) || 0) + p); };

  const gorevler = db.prepare(`
    SELECT date(tamamlanma_tarihi, ?) AS gun, COUNT(*) AS adet
    FROM gorevler
    WHERE atanan_id = ? AND durum = 'tamamlandi' AND tamamlanma_tarihi IS NOT NULL AND sistem = ?
    GROUP BY gun
  `).all(GUN_OFFSET, kullaniciId, sistem);
  for (const r of gorevler) ekle(r.gun, r.adet * KATKI_AGIRLIK.GOREV_TAMAMLAMA);

  const gunlukler = db.prepare(`
    SELECT date(olusturma_tarihi, ?) AS gun, COUNT(*) AS adet
    FROM uye_gunlukleri
    WHERE kullanici_id = ? AND sistem = ?
    GROUP BY gun
  `).all(GUN_OFFSET, kullaniciId, sistem);
  for (const r of gunlukler) ekle(r.gun, r.adet * KATKI_AGIRLIK.MANUEL_GUNLUK);

  const aktiviteler = db.prepare(`
    SELECT date(olusturma_tarihi, ?) AS gun, COUNT(*) AS adet
    FROM aktiviteler
    WHERE kullanici_id = ? AND sistem = ? AND tip NOT IN ('gorev_atandi','gorev_durum')
    GROUP BY gun
  `).all(GUN_OFFSET, kullaniciId, sistem);
  for (const r of aktiviteler) ekle(r.gun, r.adet * KATKI_AGIRLIK.AKTIVITE);

  // Pencere günlerini SQLite ile üret ki gruplama offset'iyle birebir hizalansın.
  const gunDizisi = db.prepare(`
    WITH RECURSIVE g(d) AS (
      SELECT date('now', ?, ?)
      UNION ALL
      SELECT date(d, '+1 day') FROM g WHERE d < date('now', ?)
    )
    SELECT d FROM g
  `).all(GUN_OFFSET, `-${PENCERE_GUN - 1} days`, GUN_OFFSET).map((r) => r.d);

  const gunler = gunDizisi.map((tarih) => {
    const puan = puanlar.get(tarih) || 0;
    return { tarih, puan, seviye: seviyeHesapla(puan) };
  });

  let toplamPuan = 0;
  let toplamGun = 0;
  let enUzunSeri = 0;
  let mevcutSeri = 0;
  let seriSayac = 0;
  for (const g of gunler) {
    toplamPuan += g.puan;
    if (g.puan > 0) {
      toplamGun += 1;
      seriSayac += 1;
      if (seriSayac > enUzunSeri) enUzunSeri = seriSayac;
    } else {
      seriSayac = 0;
    }
  }
  // mevcut_seri: sondan geriye ardışık dolu günler (bugünden başlayarak).
  for (let i = gunler.length - 1; i >= 0; i -= 1) {
    if (gunler[i].puan > 0) mevcutSeri += 1;
    else break;
  }

  return {
    gunler,
    ozet: { toplam_puan: toplamPuan, toplam_gun: toplamGun, mevcut_seri: mevcutSeri, en_uzun_seri: enUzunSeri },
  };
}

module.exports = { katkiTakvimiHesapla, seviyeHesapla, KATKI_AGIRLIK };
```

- [ ] **Step 4: Testin geçtiğini gör**

Run: `cd server && node --test tests/katki-puani.test.js`
Expected: PASS (2 test).

- [ ] **Step 5: Commit**

```bash
git add server/utils/katkiPuani.js server/tests/katki-puani.test.js
git commit -m "feat: katkiPuani helper - agirlikli gunluk puan ve seviye hesabi"
```

---

## Task 4: Manuel günlük CRUD endpoint'leri

**Files:**
- Modify: `server/routes/profil.js` (yeni route'lar + sabit)
- Test: `server/tests/gunluk.test.js`

- [ ] **Step 1: Başarısız testi yaz**

`server/tests/gunluk.test.js`:

```js
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Yonetici', kullanici_adi: 'yonetici1', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({ isim: 'Uye Bir', kullanici_adi: 'uye1', sifre: 'uye1234', rol_id: rolId });
  h.kullaniciEkle({ isim: 'Uye Iki', kullanici_adi: 'uye2', sifre: 'uye2234', rol_id: rolId });
});

after(() => h.temizlik());

describe('manuel gunluk CRUD', () => {
  it('ekler, listeler, sahibi siler, baskasi silemez, admin siler', async () => {
    const uye1Id = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('uye1').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye1 = await h.girisYap(server, 'uye1', 'uye1234');
      const uye2 = await h.girisYap(server, 'uye2', 'uye2234');
      const yonetici = await h.girisYap(server, 'yonetici1', 'test1234');

      // ekle
      const ekle = await h.istek(server, '/api/profil/gunluk', {
        method: 'POST',
        headers: { ...h.authHeader(uye1.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: 'EH modulu calistim', aciklama: 'Spektrum analizi', kategori: 'arastirma' }),
      });
      assert.equal(ekle.status, 201);
      const eklenen = await h.jsonYanit(ekle);
      assert.ok(eklenen.id);

      // gecersiz kategori reddedilir
      const kotuKategori = await h.istek(server, '/api/profil/gunluk', {
        method: 'POST',
        headers: { ...h.authHeader(uye1.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: 'x', kategori: 'olmayan' }),
      });
      assert.equal(kotuKategori.status, 400);

      // bos baslik reddedilir
      const bosBaslik = await h.istek(server, '/api/profil/gunluk', {
        method: 'POST',
        headers: { ...h.authHeader(uye1.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: '   ' }),
      });
      assert.equal(bosBaslik.status, 400);

      // listele
      const liste = await h.istek(server, `/api/profil/gunluk/u/${uye1Id}`, { headers: h.authHeader(uye2.token) });
      assert.equal(liste.status, 200);
      const kayitlar = await h.jsonYanit(liste);
      assert.equal(kayitlar.length, 1);
      assert.equal(kayitlar[0].baslik, 'EH modulu calistim');

      // baskasi silemez (403)
      const yetkisizSil = await h.istek(server, `/api/profil/gunluk/${eklenen.id}`, {
        method: 'DELETE', headers: h.authHeader(uye2.token),
      });
      assert.equal(yetkisizSil.status, 403);

      // admin siler
      const adminSil = await h.istek(server, `/api/profil/gunluk/${eklenen.id}`, {
        method: 'DELETE', headers: h.authHeader(yonetici.token),
      });
      assert.equal(adminSil.status, 200);

      const kalan = h.db.prepare('SELECT COUNT(*) AS s FROM uye_gunlukleri').get().s;
      assert.equal(kalan, 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('sahibi kendi gunlugunu siler', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye1 = await h.girisYap(server, 'uye1', 'uye1234');
      const ekle = await h.istek(server, '/api/profil/gunluk', {
        method: 'POST',
        headers: { ...h.authHeader(uye1.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ baslik: 'Silinecek' }),
      });
      const id = (await h.jsonYanit(ekle)).id;
      const sil = await h.istek(server, `/api/profil/gunluk/${id}`, { method: 'DELETE', headers: h.authHeader(uye1.token) });
      assert.equal(sil.status, 200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu gör**

Run: `cd server && node --test tests/gunluk.test.js`
Expected: FAIL — endpoint'ler yok (404 dönerler).

- [ ] **Step 3: Route'ları ve sabiti ekle**

`server/routes/profil.js` dosyasının üst kısmına (router tanımından sonra) sabiti ekle:

```js
const GUNLUK_KATEGORILERI = new Set(['yazilim', 'donanim', 'arastirma', 'diger']);
const GUNLUK_BASLIK_MAX = 200;
const GUNLUK_ACIKLAMA_MAX = 2000;
```

Sonra `module.exports = router;` satırının HEMEN ÖNÜNE şu route'ları ekle:

```js
// POST /api/profil/gunluk - uye kendi manuel gunlugunu ekler
router.post('/gunluk', authMiddleware, (req, res) => {
  const baslik = (req.body.baslik || '').trim();
  const aciklama = (req.body.aciklama || '').trim();
  const kategori = (req.body.kategori || '').trim();

  if (!baslik) return res.status(400).json({ hata: 'Başlık zorunlu' });
  if (baslik.length > GUNLUK_BASLIK_MAX) return res.status(400).json({ hata: 'Başlık çok uzun' });
  if (aciklama.length > GUNLUK_ACIKLAMA_MAX) return res.status(400).json({ hata: 'Açıklama çok uzun' });
  if (kategori && !GUNLUK_KATEGORILERI.has(kategori)) return res.status(400).json({ hata: 'Geçersiz kategori' });

  const sonuc = db.prepare(`
    INSERT INTO uye_gunlukleri (kullanici_id, baslik, aciklama, kategori, sistem)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.kullanici.id, baslik, aciklama || null, kategori || null, req.aktifSistem);

  res.status(201).json({ id: sonuc.lastInsertRowid, mesaj: 'Günlük eklendi' });
});

// GET /api/profil/gunluk/u/:kullaniciId - bir uyenin gunluk listesi (gizli uyeye saygili)
router.get('/gunluk/u/:kullaniciId', authMiddleware, (req, res) => {
  const hedefId = parseInt(req.params.kullaniciId);
  const hedef = db.prepare('SELECT isim_gizli FROM kullanicilar WHERE id = ? AND aktif = 1').get(hedefId);
  if (!hedef) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });

  const kendisi = req.kullanici.id === hedefId;
  const gizli = Boolean(hedef.isim_gizli && !kendisi && !req.kullanici.admin);
  if (gizli) return res.json([]);

  const kayitlar = db.prepare(`
    SELECT id, baslik, aciklama, kategori, olusturma_tarihi
    FROM uye_gunlukleri
    WHERE kullanici_id = ? AND sistem = ?
    ORDER BY olusturma_tarihi DESC
    LIMIT 50
  `).all(hedefId, req.aktifSistem);
  res.json(kayitlar);
});

// DELETE /api/profil/gunluk/:gunlukId - sahibi ya da admin siler
router.delete('/gunluk/:gunlukId', authMiddleware, (req, res) => {
  const kayit = db.prepare('SELECT kullanici_id FROM uye_gunlukleri WHERE id = ? AND sistem = ?')
    .get(req.params.gunlukId, req.aktifSistem);
  if (!kayit) return res.status(404).json({ hata: 'Günlük bulunamadı' });

  if (kayit.kullanici_id !== req.kullanici.id && !req.kullanici.admin) {
    return res.status(403).json({ hata: 'Yetki yok' });
  }

  db.prepare('DELETE FROM uye_gunlukleri WHERE id = ? AND sistem = ?').run(req.params.gunlukId, req.aktifSistem);
  res.json({ mesaj: 'Günlük silindi' });
});
```

> Not: `:gunlukId` rotası `/gunluk/u/:kullaniciId` rotasından SONRA tanımlandığı için Express önce `u/...` ile eşleşir; sıralamayı bozma. `module.exports = router;`'dan önce olmaları yeterli.

- [ ] **Step 4: Testin geçtiğini gör**

Run: `cd server && node --test tests/gunluk.test.js`
Expected: PASS (2 test).

- [ ] **Step 5: Commit**

```bash
git add server/routes/profil.js server/tests/gunluk.test.js
git commit -m "feat: manuel gunluk CRUD endpointleri (ekle/listele/sil + yetki)"
```

---

## Task 5: Katkı takvimi endpoint'i

**Files:**
- Modify: `server/routes/profil.js` (require + yeni route)
- Test: `server/tests/katki-takvimi.test.js`

- [ ] **Step 1: Başarısız testi yaz**

`server/tests/katki-takvimi.test.js`:

```js
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Yonetici', kullanici_adi: 'yonetici1', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({ isim: 'Uye Bir', kullanici_adi: 'uye1', sifre: 'uye1234', rol_id: rolId });
  h.kullaniciEkle({ isim: 'Gizli Uye', kullanici_adi: 'gizli1', sifre: 'gizli234', rol_id: rolId });
  const gizliId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('gizli1').id;
  h.db.prepare('UPDATE kullanicilar SET isim_gizli = 1 WHERE id = ?').run(gizliId);
});

after(() => h.temizlik());

describe('katki takvimi endpoint', () => {
  it('gorev + gunluk + aktivite puanlarini dondurur', async () => {
    const uye1Id = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('uye1').id;
    h.db.prepare(`INSERT INTO gorevler (baslik, atanan_id, durum, tamamlanma_tarihi, sistem)
                  VALUES (?, ?, 'tamamlandi', CURRENT_TIMESTAMP, 'teknofest')`).run('G', uye1Id);
    h.db.prepare(`INSERT INTO uye_gunlukleri (kullanici_id, baslik, sistem) VALUES (?, 'N', 'teknofest')`).run(uye1Id);

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye1 = await h.girisYap(server, 'uye1', 'uye1234');
      const yanit = await h.istek(server, `/api/profil/katki/${uye1Id}`, { headers: h.authHeader(uye1.token) });
      assert.equal(yanit.status, 200);
      const veri = await h.jsonYanit(yanit);
      assert.equal(veri.gunler.length, 371);
      assert.equal(veri.ozet.toplam_puan, 5); // gorev 3 + gunluk 2
      assert.equal(veri.gunler[veri.gunler.length - 1].puan, 5);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('gizli uyenin verisini admin olmayana bos dondurur, admine acar', async () => {
    const gizliId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('gizli1').id;
    h.db.prepare(`INSERT INTO uye_gunlukleri (kullanici_id, baslik, sistem) VALUES (?, 'Gizli not', 'teknofest')`).run(gizliId);

    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye1 = await h.girisYap(server, 'uye1', 'uye1234');
      const yonetici = await h.girisYap(server, 'yonetici1', 'test1234');

      const gizliYanit = await h.istek(server, `/api/profil/katki/${gizliId}`, { headers: h.authHeader(uye1.token) });
      const gizliVeri = await h.jsonYanit(gizliYanit);
      assert.equal(gizliVeri.ozet.toplam_puan, 0, 'admin olmayana bos');

      const adminYanit = await h.istek(server, `/api/profil/katki/${gizliId}`, { headers: h.authHeader(yonetici.token) });
      const adminVeri = await h.jsonYanit(adminYanit);
      assert.equal(adminVeri.ozet.toplam_puan, 2, 'admine acik (gunluk x2)');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
```

- [ ] **Step 2: Testin başarısız olduğunu gör**

Run: `cd server && node --test tests/katki-takvimi.test.js`
Expected: FAIL — `/api/profil/katki/:id` yok (404).

- [ ] **Step 3: require ve route'u ekle**

`server/routes/profil.js` üstündeki require'lara ekle:

```js
const { katkiTakvimiHesapla } = require('../utils/katkiPuani');
```

`module.exports = router;`'dan önce route'u ekle:

```js
// GET /api/profil/katki/:id - bir uyenin katki takvimi (yesil kareler)
router.get('/katki/:id', authMiddleware, (req, res) => {
  const hedefId = parseInt(req.params.id);
  const hedef = db.prepare('SELECT isim_gizli FROM kullanicilar WHERE id = ? AND aktif = 1').get(hedefId);
  if (!hedef) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });

  const kendisi = req.kullanici.id === hedefId;
  const gizli = Boolean(hedef.isim_gizli && !kendisi && !req.kullanici.admin);
  if (gizli) {
    return res.json({ gunler: [], ozet: { toplam_puan: 0, toplam_gun: 0, mevcut_seri: 0, en_uzun_seri: 0 } });
  }

  const veri = katkiTakvimiHesapla({ kullaniciId: hedefId, sistem: req.aktifSistem, db });
  res.json(veri);
});
```

- [ ] **Step 4: Testin geçtiğini gör**

Run: `cd server && node --test tests/katki-takvimi.test.js`
Expected: PASS (2 test).

- [ ] **Step 5: Tüm backend testlerini çalıştır (regresyon yok)**

Run: `cd server && npm test`
Expected: Tüm testler PASS (yeni 4 dosya dahil).

- [ ] **Step 6: Commit**

```bash
git add server/routes/profil.js server/tests/katki-takvimi.test.js
git commit -m "feat: katki takvimi endpointi (gizli uyeye saygili)"
```

---

## Task 6: `KatkiTakvimi` frontend bileşeni

**Files:**
- Create: `client/src/components/KatkiTakvimi.js`
- Test: `client/src/components/KatkiTakvimi.test.js`

- [ ] **Step 1: Render smoke testini yaz**

`client/src/components/KatkiTakvimi.test.js`:

```js
import { render, screen, waitFor } from '@testing-library/react';
import KatkiTakvimi from './KatkiTakvimi';
import api from '../api/client';

jest.mock('../api/client');

test('ozet ve kareleri render eder', async () => {
  const gunler = Array.from({ length: 371 }, (_, i) => ({
    tarih: `2026-01-01`, puan: i === 370 ? 5 : 0, seviye: i === 370 ? 3 : 0,
  }));
  api.get.mockResolvedValue({
    data: { gunler, ozet: { toplam_puan: 5, toplam_gun: 1, mevcut_seri: 1, en_uzun_seri: 1 } },
  });

  render(<KatkiTakvimi kullaniciId={1} />);

  await waitFor(() => expect(screen.getByText(/katkı/i)).toBeInTheDocument());
  expect(api.get).toHaveBeenCalledWith('/profil/katki/1');
});
```

- [ ] **Step 2: Testin başarısız olduğunu gör**

Run: `cd client && CI=true npx react-scripts test --watchAll=false src/components/KatkiTakvimi.test.js`
Expected: FAIL — `Cannot find module './KatkiTakvimi'`.

- [ ] **Step 3: Bileşeni yaz**

`client/src/components/KatkiTakvimi.js`:

```jsx
import { useEffect, useState } from 'react';
import api from '../api/client';

// GitHub "yesil kareler" benzeri katki takvimi. 53 hafta x 7 gun izgara.
const SEVIYE_RENK = ['bg-gray-100', 'bg-green-200', 'bg-green-400', 'bg-green-600', 'bg-green-800'];
const GUN_ETIKET = ['Pzt', '', 'Çar', '', 'Cum', '', ''];
const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function tarihMetni(tarih) {
  const [y, a, g] = tarih.split('-');
  return `${parseInt(g)} ${AYLAR[parseInt(a) - 1]} ${y}`;
}

export default function KatkiTakvimi({ kullaniciId }) {
  const [veri, setVeri] = useState(null);
  const [hata, setHata] = useState(false);

  useEffect(() => {
    let iptal = false;
    api.get(`/profil/katki/${kullaniciId}`)
      .then((res) => { if (!iptal) setVeri(res.data); })
      .catch(() => { if (!iptal) setHata(true); });
    return () => { iptal = true; };
  }, [kullaniciId]);

  if (hata) return null;
  if (!veri) return <div className="card p-4 sm:p-6 mb-4 animate-pulse h-40" />;

  const { gunler, ozet } = veri;
  // 371 gun -> 53 sutun x 7 satir (sutun = hafta). gunler[0] en eski, son eleman bugun.
  const haftalar = [];
  for (let i = 0; i < gunler.length; i += 7) haftalar.push(gunler.slice(i, i + 7));

  return (
    <div className="card p-4 sm:p-6 mb-4">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="font-semibold text-gray-800">Katkı Takvimi</h2>
        <div className="text-sm text-gray-500 flex gap-4">
          <span><strong className="text-gray-700">{ozet.toplam_puan}</strong> puan</span>
          <span>Güncel seri: <strong className="text-gray-700">{ozet.mevcut_seri}</strong> gün</span>
          <span>En uzun: <strong className="text-gray-700">{ozet.en_uzun_seri}</strong> gün</span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="flex gap-[3px]" style={{ minWidth: 'max-content' }}>
          <div className="flex flex-col gap-[3px] mr-1 text-[10px] text-gray-400 justify-around">
            {GUN_ETIKET.map((g, i) => <span key={i} className="h-[11px] leading-[11px]">{g}</span>)}
          </div>
          {haftalar.map((hafta, hi) => (
            <div key={hi} className="flex flex-col gap-[3px]">
              {hafta.map((gun) => (
                <div
                  key={gun.tarih + hi}
                  className={`w-[11px] h-[11px] rounded-sm ${SEVIYE_RENK[gun.seviye]}`}
                  title={`${tarihMetni(gun.tarih)} — ${gun.puan} puan`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-1 mt-3 text-[11px] text-gray-400">
        <span>Az</span>
        {SEVIYE_RENK.map((renk, i) => <span key={i} className={`w-[11px] h-[11px] rounded-sm ${renk}`} />)}
        <span>Çok</span>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Testin geçtiğini gör**

Run: `cd client && CI=true npx react-scripts test --watchAll=false src/components/KatkiTakvimi.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/components/KatkiTakvimi.js client/src/components/KatkiTakvimi.test.js
git commit -m "feat: KatkiTakvimi bileseni - yesil kareler izgarasi"
```

---

## Task 7: `GunlukBolumu` frontend bileşeni (form + liste)

**Files:**
- Create: `client/src/components/GunlukBolumu.js`

- [ ] **Step 1: Bileşeni yaz**

`client/src/components/GunlukBolumu.js`:

```jsx
import { useEffect, useState } from 'react';
import api from '../api/client';

const KATEGORILER = [
  { id: '', ad: 'Kategori (opsiyonel)' },
  { id: 'yazilim', ad: 'Yazılım' },
  { id: 'donanim', ad: 'Donanım' },
  { id: 'arastirma', ad: 'Araştırma' },
  { id: 'diger', ad: 'Diğer' },
];
const KATEGORI_AD = { yazilim: 'Yazılım', donanim: 'Donanım', arastirma: 'Araştırma', diger: 'Diğer' };

// duzenlenebilir: kendi profili (form + sil), false: salt-okunur liste.
export default function GunlukBolumu({ kullaniciId, duzenlenebilir }) {
  const [kayitlar, setKayitlar] = useState([]);
  const [baslik, setBaslik] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [kategori, setKategori] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState('');

  const listeyiYukle = () => {
    api.get(`/profil/gunluk/u/${kullaniciId}`)
      .then((res) => setKayitlar(res.data))
      .catch(() => setKayitlar([]));
  };

  useEffect(() => { listeyiYukle(); /* eslint-disable-next-line */ }, [kullaniciId]);

  const ekle = async (e) => {
    e.preventDefault();
    setHata('');
    if (!baslik.trim()) { setHata('Başlık zorunlu'); return; }
    setYukleniyor(true);
    try {
      await api.post('/profil/gunluk', { baslik, aciklama, kategori });
      setBaslik(''); setAciklama(''); setKategori('');
      listeyiYukle();
    } catch (err) {
      setHata(err.response?.data?.hata || 'Günlük eklenemedi');
    } finally {
      setYukleniyor(false);
    }
  };

  const sil = async (id) => {
    try {
      await api.delete(`/profil/gunluk/${id}`);
      listeyiYukle();
    } catch { /* sessiz - liste yenilenince zaten gorunur */ }
  };

  return (
    <div className="card p-4 sm:p-6 mb-4">
      <h2 className="font-semibold text-gray-800 mb-4">Çalışma Günlüğü</h2>

      {duzenlenebilir && (
        <form onSubmit={ekle} className="space-y-3 mb-5">
          <input
            className="form-input" placeholder="Başlık (örn. EH modülü üzerine çalıştım)"
            value={baslik} onChange={(e) => setBaslik(e.target.value)} maxLength={200}
          />
          <textarea
            className="form-input" placeholder="Açıklama (opsiyonel)" rows={2}
            value={aciklama} onChange={(e) => setAciklama(e.target.value)} maxLength={2000}
          />
          <div className="flex gap-2 flex-wrap">
            <select className="form-input flex-1" value={kategori} onChange={(e) => setKategori(e.target.value)}>
              {KATEGORILER.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}
            </select>
            <button type="submit" disabled={yukleniyor} className="btn-primary disabled:opacity-60">
              {yukleniyor ? 'Ekleniyor...' : 'Günlük Ekle'}
            </button>
          </div>
          {hata && <p className="text-sm text-red-600">{hata}</p>}
        </form>
      )}

      {kayitlar.length === 0 ? (
        <p className="text-sm text-gray-400">Henüz günlük yok.</p>
      ) : (
        <ul className="space-y-3">
          {kayitlar.map((k) => (
            <li key={k.id} className="border border-gray-100 rounded-lg p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800">{k.baslik}</p>
                  {k.aciklama && <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{k.aciklama}</p>}
                  <div className="flex gap-2 mt-2 text-xs text-gray-400">
                    {k.kategori && <span className="px-2 py-0.5 bg-gray-100 rounded-full">{KATEGORI_AD[k.kategori] || k.kategori}</span>}
                    <span>{new Date(k.olusturma_tarihi).toLocaleDateString('tr-TR')}</span>
                  </div>
                </div>
                {duzenlenebilir && (
                  <button onClick={() => sil(k.id)} className="text-xs text-red-500 hover:text-red-700 shrink-0">Sil</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

> Not: `form-input`, `btn-primary`, `card` sınıfları projede mevcut (Profil.js bunları kullanıyor). Eğer `btn-primary` yoksa, Profil.js'teki mevcut buton sınıfını (örn. inline Tailwind) kopyala.

- [ ] **Step 2: Build'in kırılmadığını doğrula**

Run: `cd client && CI=true npx react-scripts build 2>&1 | tail -5` (ya da en azından lint/derleme için) — alternatif: bir sonraki task'ta sayfaya bağlanınca doğrulanır.
Expected: Derleme hatası yok (bileşen henüz import edilmediği için tree-shake edilebilir; asıl doğrulama Task 8'de).

- [ ] **Step 3: Commit**

```bash
git add client/src/components/GunlukBolumu.js
git commit -m "feat: GunlukBolumu bileseni - gunluk ekleme formu ve listesi"
```

---

## Task 8: Profil sayfalarına entegrasyon

**Files:**
- Modify: `client/src/pages/Profil.js`
- Modify: `client/src/pages/ProfilGoruntule.js`

- [ ] **Step 1: `Profil.js`'e import ekle**

`client/src/pages/Profil.js` üst importlarına ekle:

```js
import KatkiTakvimi from '../components/KatkiTakvimi';
import GunlukBolumu from '../components/GunlukBolumu';
```

- [ ] **Step 2: `Profil.js`'e bileşenleri yerleştir**

`Profil.js` JSX'inde, `<div className="p-4 sm:p-6 max-w-2xl mx-auto">` kapsayıcısı içinde, mevcut son kartın altına (kapanış `</div>`'inden hemen önce) ekle:

```jsx
      {kullanici?.id && (
        <>
          <KatkiTakvimi kullaniciId={kullanici.id} />
          <GunlukBolumu kullaniciId={kullanici.id} duzenlenebilir />
        </>
      )}
```

> Not: `kullanici` `AuthContext`'ten gelir; Profil.js zaten `kullanici.id`'yi kullanıyor (örn. `api.put('/uyeler/${kullanici.id}')`).

- [ ] **Step 3: `ProfilGoruntule.js`'e import ekle**

`client/src/pages/ProfilGoruntule.js` üst importlarına ekle:

```js
import KatkiTakvimi from '../components/KatkiTakvimi';
import GunlukBolumu from '../components/GunlukBolumu';
```

- [ ] **Step 4: `ProfilGoruntule.js`'e bileşenleri yerleştir**

`ProfilGoruntule.js`'te profil/istatistik bloğunun altına, `id` (useParams'tan gelen görüntülenen üye id'si) ile ekle. Bileşenlerin render edildiği ana JSX bloğunun sonuna (en dış kapsayıcının kapanışından önce):

```jsx
      <KatkiTakvimi kullaniciId={id} />
      <GunlukBolumu kullaniciId={id} duzenlenebilir={false} />
```

> Not: `id` `useParams()`'tan string gelir; endpoint string id'yi `parseInt` ile çözdüğü için sorun olmaz.

- [ ] **Step 5: Derlemeyi ve görünümü doğrula**

Run: `cd client && CI=true npx react-scripts build 2>&1 | tail -8`
Expected: "Compiled successfully" (uyarı olabilir ama hata olmamalı).

Manuel görsel doğrulama (opsiyonel ama önerilir): `npm start` ile aç, kendi profilinde takvim + günlük formu görünmeli; bir günlük ekle, kare/seri güncellensin; başka bir üyenin profilinde (ProfilGoruntule) takvim görünmeli, günlük salt-okunur olmalı.

- [ ] **Step 6: Commit**

```bash
git add client/src/pages/Profil.js client/src/pages/ProfilGoruntule.js
git commit -m "feat: katki takvimi ve gunluk bolumu profil sayfalarina eklendi"
```

---

## Task 9: Final doğrulama

- [ ] **Step 1: Tüm backend testleri**

Run: `cd server && npm test`
Expected: Tüm testler PASS (mevcut + yeni 4 dosya).

- [ ] **Step 2: Frontend testleri**

Run: `cd client && CI=true npx react-scripts test --watchAll=false`
Expected: Tüm testler PASS.

- [ ] **Step 3: Frontend production build**

Run: `cd client && CI=true npx react-scripts build 2>&1 | tail -5`
Expected: Compiled successfully.

- [ ] **Step 4: (Varsa) E2E akıl sağlığı**

Run: `npm run test:e2e` (kök dizin) — yalnızca mevcut E2E'lerin bozulmadığını doğrulamak için.
Expected: Mevcut testler PASS (bu özellik için yeni E2E zorunlu değil).

---

## Self-Review Notu (spec kapsama)

- Spec §3.1 `uye_gunlukleri` → Task 1 ✓
- Spec §3.2 `gorevler.tamamlanma_tarihi` + doldurma + "kabul edilen davranış" (geri alınca NULL) → Task 1 + Task 2 ✓
- Spec §4 puanlama (×3/×2/×1), deny-list, +3h offset, 5 seviye, 53 hafta → Task 3 ✓
- Spec §5.1 katki endpoint (gizli → boş veri, 404 değil) → Task 5 ✓
- Spec §5.2 günlük CRUD (route belirsizliği düzeltilmiş: liste `u/:kullaniciId`, sil `:gunlukId`), kategori allowlist, yetki → Task 4 ✓
- Spec §6 frontend (KatkiTakvimi, GunlukBolumu, iki sayfa) → Task 6/7/8 ✓
- Spec §7 güvenlik (sistem scope, parametreli, gizli, yetki, uzunluk limiti, düz text) → Task 4/5/7 ✓
- Spec §8 test → Task 2/3/4/5 + frontend smoke ✓
