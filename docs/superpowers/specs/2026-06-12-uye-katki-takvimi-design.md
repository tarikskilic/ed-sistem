# Tasarım — Üye Katkı Takvimi (Yeşil Kareler) + Manuel Günlük

**Tarih:** 2026-06-12
**Durum:** Onay bekliyor → implementasyon planı çıkarılacak

## 1. Amaç

Üyelerin yaptığı katkıyı (tamamlanan görevler, manuel çalışma günlükleri ve diğer
sistem aktiviteleri) GitHub'daki "yeşil kareler" (contribution graph) gibi bir takvim
ısı haritasında göstermek. İki yeni yetenek:

1. **Manuel günlük (`uye_gunlukleri`):** Üye kendi profilinden "bugün şunu yaptım" diye
   başlık + açıklama + opsiyonel kategori içeren bir çalışma günlüğü ekler.
2. **Katkı takvimi:** Otomatik aktiviteler + tamamlanan görevler + manuel günlükler
   ağırlıklı puanlanıp güne göre gruplanır, herkesin profilinde renkli ızgara olarak görünür.

Görünürlük: **herkesin profilinde** (kendi profilim `Profil.js` + başkasının profili
`ProfilGoruntule.js`). Mevcut `gizli üye` mantığına saygılı.

## 2. Bağlam / Mevcut Durum (doğrulanmış)

- `aktiviteler` tablosu (`id, kullanici_id, tip, mesaj, kaynak_turu, kaynak_id, sistem,
  olusturma_tarihi`) zaten görev durum değişimi, pano, kaynak, harita, ortak eğitim, yardım
  vb. olayları kaydediyor. **Geçmiş veri mevcut** — katkı takvimi geriye dönük dolu başlar.
- `gorevler` tablosunda **tamamlanma tarihi YOK** (sadece `olusturma_tarihi` + `durum`).
  Bu spec'in eklediği `tamamlanma_tarihi` kolonu **net-new**'dir.
  - ⚠️ Not (reviewer 2. madde): `tamamlanma_tarihi` adlı kolon `konu_ilerlemesi`
    tablosunda zaten var ama o **farklı bir tablo** (ortak eğitim konu ilerlemesi). Bizim
    eklediğimiz kolon `gorevler` üzerindedir, çakışma yoktur.
  - `docs/superpowers/specs/` boş; **önceki bir görev-geçmişi spec'i yok**. Bu iş tamamen
    bu spec'e aittir, başka bir plana bağımlı değildir.
- `gorev_durum` aktivitesi her durum değişiminde loglanır (bekliyor→devam→test→tamamlandi),
  yani aktivite kaydından "tamamlandı"yı ayırmak `mesaj` parse etmeyi gerektirir — kırılgan.
  Bunun yerine `gorevler.tamamlanma_tarihi` kullanılır.
- `GET /api/profil/u/:id` herkese açık profil endpoint'i `kullanici + istatistik + rozetler`
  döner ve `gizli` (isim_gizli) üyeyi admin olmayanlardan gizler. Katkı/günlük endpoint'leri
  aynı `gizli` mantığını uygular.
- Tüm sistem `sistem` (req.aktifSistem) ile çok-sistemli scope'lanır. Tüm yeni sorgular da
  bu kolonla scope'lanmalı ve **parametreli** olmalı.

## 3. Veri Modeli

### 3.1 Yeni tablo: `uye_gunlukleri`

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

`db/database.js → init()` şema bloğuna eklenir. Yeni tablo olduğu için migration gerekmez
(`CREATE TABLE IF NOT EXISTS`).

### 3.2 Yeni kolon: `gorevler.tamamlanma_tarihi`

`init()` içinde mevcut `PRAGMA table_info(gorevler)` migration deseniyle eklenir:

```js
const gorevKolonlari = db.prepare("PRAGMA table_info(gorevler)").all().map(k => k.name);
if (!gorevKolonlari.includes('tamamlanma_tarihi')) {
  db.prepare("ALTER TABLE gorevler ADD COLUMN tamamlanma_tarihi DATETIME").run();
}
```

Idempotent — tekrar çalışsa da sorun çıkmaz.

**Doldurma kuralı (`PUT /api/gorevler/:id/durum`):**
- `durum === 'tamamlandi'` olunca `tamamlanma_tarihi = CURRENT_TIMESTAMP` set edilir.
- `durum` başka bir değere çekilirse `tamamlanma_tarihi = NULL`'a döner.

**⚠️ Kabul edilen davranış (reviewer 3. madde):** Bir görev `tamamlandi`'dan başka duruma
çekilince `tamamlanma_tarihi` NULL olur ve o günün katkı karesi geriye dönük **soluklaşır**.
GitHub'da katkı geçmişi değişmezken burada değişebilir. Bu **bilinçli ve kabul edilen**
davranıştır: yanlış işaretlenmiş bir görev puan vermemelidir. Bug olarak değerlendirilmemeli.

## 4. Puanlama — `server/utils/katkiPuani.js`

Ağırlık sabitleri:

```js
const KATKI_AGIRLIK = {
  GOREV_TAMAMLAMA: 3,
  MANUEL_GUNLUK: 2,
  AKTIVITE: 1,
};
```

Üç kaynak güne göre gruplanıp puanları toplanır:

1. **Tamamlanan görevler (× 3)** — kaynak `gorevler.tamamlanma_tarihi`:
   `WHERE atanan_id = ? AND durum = 'tamamlandi' AND tamamlanma_tarihi IS NOT NULL AND sistem = ?`
2. **Manuel günlükler (× 2)** — kaynak `uye_gunlukleri`:
   `WHERE kullanici_id = ? AND sistem = ?`
3. **Diğer aktiviteler (× 1)** — kaynak `aktiviteler`:
   `WHERE kullanici_id = ? AND sistem = ? AND tip NOT IN ('gorev_atandi','gorev_durum')`
   - Deny-list: `gorev_atandi` (atayanın aktivitesi, katkı değil) ve `gorev_durum`
     (görev olayları zaten kaynak 1'de sayılıyor — çift sayımı önler) hariç tutulur.
   - Deny-list yaklaşımı yeni aktivite tiplerine dayanıklıdır (yeni tip otomatik 1 puan sayılır).

### 4.1 Gün gruplama ve saat dilimi (reviewer 4. madde)

Gruplama `date(tarih, '+3 hours')` ile yapılır. **Türkiye 2016'dan beri kalıcı UTC+3'tür
(yaz saati uygulaması yok)**, dolayısıyla sabit `+3 hours` offset güvenlidir ve kare gün
kaymaz. Üç kaynak da aynı offset'i kullanır ki günler tutarlı hizalansın.

### 4.2 Yoğunluk seviyeleri

Günlük toplam puana göre 5 seviye (sabit eşikler):

| Seviye | Puan aralığı |
|--------|--------------|
| 0      | 0            |
| 1      | 1–2          |
| 2      | 3–5          |
| 3      | 6–9          |
| 4      | 10+          |

### 4.3 Pencere

**Son 53 hafta** (GitHub tarzı rolling pencere). Yıl seçici yok (YAGNI). Pencere bugünden
geriye 53 × 7 = 371 günü kapsar; ızgara haftanın başına hizalanır.

### 4.4 Helper API

```js
// katkiTakvimiHesapla({ kullaniciId, sistem, db }) → { gunler, ozet }
//   gunler: [{ tarih: 'YYYY-MM-DD', puan: number, seviye: 0..4 }]  (53 haftalık aralık)
//   ozet:   { toplam_puan, toplam_gun, mevcut_seri, en_uzun_seri }
```

`mevcut_seri` / `en_uzun_seri`: puanı > 0 olan ardışık günler. Seri hesabı da `+3 hours`
ile hizalanmış günler üzerinden yürür.

## 5. API (`server/routes/profil.js`)

### 5.1 Katkı takvimi

`GET /api/profil/katki/:id`
- `:id` = **kullanıcı id**.
- `gizli` üye + viewer admin değil + kendisi değil → **boş veri döner** (`gunler: []`,
  `ozet` sıfırlanmış). 404 DEĞİL — `u/:id` profili maskeleyip döndürdüğü gibi (404 atmadığı
  gibi), katkı da boş dönmeli ki profil sayfası sorunsuz render olsun. Kullanıcı hiç yoksa 404.
- Döner: `{ gunler, ozet }` (bkz. §4.4). `apiEnvelope` ile sarılır.

### 5.2 Manuel günlük CRUD

Reviewer 1. madde — path belirsizliği giderildi: **liste** `u/:kullaniciId` deseniyle,
**silme** kayıt id'siyle. Aynı path metoda göre farklı kaynak anlamına gelmez.

- `POST /api/profil/gunluk` (auth)
  - Body: `{ baslik, aciklama?, kategori? }`
  - `kullanici_id = req.kullanici.id`, `sistem = req.aktifSistem`
  - Doğrulama: `baslik` zorunlu + uzunluk limiti (örn. ≤ 200), `aciklama` limiti (örn. ≤ 2000),
    `kategori` sabit `GUNLUK_KATEGORILERI` set'inden biri ya da boş.
  - **`aktiviteler`'e YAZMAZ** — günlük zaten doğrudan 2 puan; ayrıca loglanırsa çift sayım olur.
- `GET /api/profil/gunluk/u/:kullaniciId` (auth)
  - Üyenin günlük listesi (en yeni önce, limit'li — örn. son 50).
  - `gizli` üyeye saygılı (katki endpoint'i ile aynı kural).
- `DELETE /api/profil/gunluk/:gunlukId` (auth)
  - Sadece kendi günlüğü (`kullanici_id === req.kullanici.id`) ya da admin silebilir.
  - Aksi halde 403 `{ hata: 'Yetki yok' }`.

Sabitler:
```js
const GUNLUK_KATEGORILERI = new Set(['yazilim', 'donanim', 'arastirma', 'diger']);
```

Tüm endpoint'ler: `sistem` scope'lu, parametreli sorgu, hata `{ hata: '...' }` formatı.

## 6. Frontend (`client/src`)

### 6.1 `components/KatkiTakvimi.js`

- 53 hafta × 7 gün ızgara; yeşil tonlu kareler (seviye 0–4). Marka mavisinden ayrı,
  bilinçli GitHub-yeşili paleti (5 tonluk skala, Tailwind).
- Hover tooltip: `tarih + puan` (örn. "12 Haz 2026 — 7 puan").
- Ay etiketleri (üstte), gün etiketleri (Pzt/Çar/Cum), alt legend (Az → Çok).
- Üst özet şeridi: toplam katkı + mevcut seri + en uzun seri.
- Prop: `kullaniciId`. `/profil/katki/:id`'den okur (lazy-load).
- Hem `Profil.js` (kendi id) hem `ProfilGoruntule.js` (görüntülenen id) içinde kullanılır.

### 6.2 `components/GunlukForm.js` + liste

- `Profil.js`'te (kendi profil): başlık + açıklama + kategori select'li ekleme formu;
  altında günlük listesi (her satırda sil butonu).
- `ProfilGoruntule.js`'te: salt-okunur günlük listesi (sil yok).
- Günlük metni **düz text** render edilir (Markdown değil) — XSS yüzeyi açma.

### 6.3 Sayfa entegrasyonu

- `Profil.js`: mevcut kartların altına KatkiTakvimi (kendi id) + günlük bölümü.
- `ProfilGoruntule.js`: istatistik/rozet bölümüyle birlikte KatkiTakvimi + salt-okunur günlük.

## 7. Güvenlik / Konvansiyon

- Tüm sorgular `sistem = req.aktifSistem` ile scope, parametreli (SQL injection'a karşı).
- `gizli` üye verisi admin olmayanlara sızdırılmaz (katki + günlük listesi).
- Yetki: günlük silme kendi kaydı ya da admin; aksi 403.
- Girdi doğrulama: başlık/açıklama uzunluk limiti, kategori allowlist.
- Hata mesajları Türkçe `{ hata }` formatı; `apiEnvelope` standart zarfa çevirir.
- CommonJS, Türkçe adlar, `better-sqlite3` senkron prepared statement deseni.

## 8. Test (`server/tests/`, `node:test`)

- `katkiPuani` helper birim testi: gün gruplama (+3h offset), ağırlık çarpanları,
  seviye eşikleri, çift sayım olmaması (gorev_durum sayılmıyor), seri hesabı.
- Günlük CRUD + yetki: ekleme, listeleme, kendi kaydını silme, **başkasının kaydını
  silememe (403)**, admin silebilme, kategori doğrulama (geçersiz kategori reddi).
- Katkı endpoint'i: tamamlanan görev (×3) + günlük (×2) + aktivite (×1) doğru toplanıyor;
  `gorev_atandi`/`gorev_durum` sayılmıyor; **gizli üye gizleniyor**.
- `PUT /api/gorevler/:id/durum`: `tamamlandi` → `tamamlanma_tarihi` set; başka durum → NULL.
- Test kuralı: `'admin'` kullanıcı adını tekrar ekleme (seed çakışması); test üyelerine
  farklı adlar ver (`lider1`, `uye1`).

## 9. Kapsam Dışı (YAGNI)

- Yıl/dönem seçici (sadece rolling 53 hafta).
- Günlük düzenleme (sadece ekle/sil/listele).
- Günlük için dosya eki / görsel.
- Liderlik tablosu / sıralama (ayrı bir özellik olabilir).
- Katkı puanı önbellekleme (okuma anında türetme yeterli; gerekirse sonra eklenir).
