# Üye Profili + Görev Geçmişi (Log) — Tasarım

**Tarih:** 2026-06-12
**Durum:** Onaylandı

## 1. Amaç

İki bağlantılı ihtiyaç:

1. **Üye profili erişimi:** Üyelere tıklanınca profilleri açılsın. Temel profil
   (istatistik + rozet) herkese açık kalır; **görev geçmişi (log)** bölümü yalnızca
   adminlere görünür.
2. **Görev yaşam döngüsü:** Bir görev "Tamamlandı"ya geçince Kanban panosunda **en fazla
   1 gün** durur, sonra panodan otomatik düşer ve yalnızca kişinin görev geçmişinde
   (log) kalır. Adminler bu geçmişi üye özelinde görüntüleyebilir ve gerekirse bir
   görevin durumunu geri alabilir.

## 2. Kararlar (netleştirilmiş)

- **Tamamlandı kolonu kalır** (4 kolon: Yapılacak / Devam / Test / Tamamlandı).
  Tamamlandı kolonu pratikte "son 1 günde bitenler" gibi davranır.
- **Yaş eşiği backend'de:** `durum = 'tamamlandi' AND tamamlanma_tarihi < datetime('now','-1 day')`
  olan görevler Kanban sorgusundan **çıkarılır**. SQLite UTC ile tutarlı hesaplar;
  frontend'de timer/cron gerekmez.
- **Yeni tablo YOK.** Log = `gorevler` tablosunun `atanan_id` ile filtrelenmiş hâli.
  Görev tamamlanınca satır silinmez, sadece `durum` değişir; veri zaten kalıcıdır.
- **Log içeriği:** Üyeye atanmış **tüm** görevler (aktif + tamamlanmış), durum + tarihlerle.
- **Profil erişimi:** Temel profil herkese açık; log bölümü admin-only.
- **Geri al:** Log'da admin, mevcut `PUT /api/gorevler/:id/durum` ile bir görevin
  durumunu değiştirebilir (örn. yanlışlıkla tamamlanan görevi "Devam"a geri alma).
  Geri alınınca `tamamlanma_tarihi` NULL'a düşer, dolayısıyla görev **Kanban panosuna
  geri döner** (yaş filtresinden çıkar). İstenen davranış budur.
- **Geri alma yalnızca admin:** Bir görev 1 günden eski tamamlanmışsa atanan üye onu
  artık hiçbir ekranda göremez (log admin-only), dolayısıyla durumunu da değiştiremez —
  yalnızca admin geri alabilir. Bilinçli karar. (`PUT /:id/durum` yetkisi teknik olarak
  "admin ya da atanan"dır; ama atanan üyeye bu görevi gösteren bir arayüz yoktur.)
- **Tekrar tamamlanma:** `tamamlanma_tarihi` her zaman *son* `tamamlandi` anını tutar
  (geri alınca `NULL`, tekrar tamamlanınca güncel zaman).
- **Saat dilimi:** `CURRENT_TIMESTAMP` UTC'yi `Z`'siz yazar. Frontend tarihi gösterirken
  UTC olarak parse edip (sonuna `Z` ekleyerek) yerel saate çevirir.

## 3. Backend Değişiklikleri (`server/`)

### 3.1 `db/database.js` — migration
- `gorevler` tablosuna `tamamlanma_tarihi DATETIME` kolonu ekle. Mevcut migration
  desenini izle:
  ```js
  const gorevKolonlari = db.prepare("PRAGMA table_info(gorevler)").all().map((k) => k.name);
  if (!gorevKolonlari.includes('tamamlanma_tarihi')) {
    db.prepare("ALTER TABLE gorevler ADD COLUMN tamamlanma_tarihi DATETIME").run();
  }
  ```
- (İsteğe bağlı) `idx_gorevler_atanan` indeksi log sorgusu için. Veri hacmi küçük,
  şart değil — eklenebilir.

### 3.2 `routes/gorevler.js`

**`PUT /:id/durum`** — durum yazılırken `tamamlanma_tarihi` yönetimi:
- Yeni durum `tamamlandi` ise: `tamamlanma_tarihi = CURRENT_TIMESTAMP`.
- Yeni durum `tamamlandi` *değilse* (geri alma dahil): `tamamlanma_tarihi = NULL`.
- Tek `UPDATE` ile `durum` ve `tamamlanma_tarihi` birlikte yazılır.
- Mevcut aktivite log'u (`gorev_durum`) ve bildirim mantığı aynen korunur.

**`GET /`** (Kanban) — tamamlanmış-eski görevleri panodan çıkar:
- Ortak filtre fragment'i tanımla:
  ```sql
  AND NOT (g.durum = 'tamamlandi'
           AND (g.tamamlanma_tarihi IS NULL
                OR g.tamamlanma_tarihi < datetime('now', '-1 day')))
  ```
- Bu fragment'i tüm board sorgu dallarına (admin/lider/üye × grupId var/yok) ekle.
- `GOREV_SELECT` zaten `g.*` çektiği için `tamamlanma_tarihi` yanıta otomatik gelir.
- Not: migration öncesi tamamlanmış eski görevlerin `tamamlanma_tarihi`'si `NULL` —
  bunlar panoya gelmez, doğrudan log'da kalır (kabul edilen davranış).

### 3.3 `routes/profil.js` — yeni endpoint
- **`GET /api/profil/u/:id/gorevler`** — `authMiddleware` + `adminMiddleware` (admin-only).
- Üyeye atanmış tüm görevleri döner:
  ```sql
  SELECT g.id, g.baslik, g.aciklama, g.durum, g.son_tarih,
         g.olusturma_tarihi, g.tamamlanma_tarihi,
         atayan.isim AS atayan_isim, gr.isim AS grup_isim, gr.renk AS grup_renk
  FROM gorevler g
  LEFT JOIN kullanicilar atayan ON g.atayan_id = atayan.id
  LEFT JOIN gruplar gr ON g.grup_id = gr.id
  WHERE g.atanan_id = ? AND g.sistem = ?
  ORDER BY (g.durum = 'tamamlandi') ASC,
           COALESCE(g.tamamlanma_tarihi, g.olusturma_tarihi) DESC
  ```
  (Aktifler önce; tamamlananlar tamamlanma tarihine göre yeni→eski.)
- Üye yoksa 404.

## 4. Frontend Değişiklikleri (`client/`)

### 4.1 `pages/Gorevler.js`
- Kanban davranışı değişmez (4 kolon aynen). Backend filtrelediği için Tamamlandı
  kolonu kendiliğinden "son 1 gün" gösterir; ekstra frontend mantığı gerekmez.
- Görev kartı/dropdown aynen kalır.

### 4.2 `pages/ProfilGoruntule.js`
- `useAuth()` ile `kullanici?.admin` kontrolü.
- Admin ise `GET /profil/u/:id/gorevler` çek, **"Görev Geçmişi"** kartı render et:
  - Her görev: başlık, durum rozeti (mevcut `KOLONLAR`/`badge` stilleri benzeri),
    atayan, grup etiketi, son_tarih, tamamlanma_tarihi.
  - Durum select'i ile **geri al**: değiştirince `PUT /gorevler/:id/durum` çağrılır,
    liste yenilenir (optimistic veya re-fetch).
  - Boş durum: "Bu üyeye atanmış görev yok."
- Tarih gösterimi: UTC parse → yerel (`new Date(t.replace(' ', 'T') + 'Z')` veya eşdeğeri).
- Normal üye bu kartı **görmez**; istatistik/rozet kısmı değişmez.

### 4.3 `pages/Admin.js` (Üyeler sekmesi)
- Üye satırlarındaki isim/avatar `/profil/:id`'ye linklenir (EkipIlerlemesi zaten linkli).

## 5. Yetki / Güvenlik

- Log endpoint `adminMiddleware` ile korunur — non-admin 403 alır.
- Geri al, mevcut `PUT /:id/durum` yetki kontrolüne tabi (admin ya da atanan).
- Tüm sorgular parametreli (better-sqlite3 prepared statements).
- `sistem` izolasyonu korunur (`req.aktifSistem`).

## 6. Test (`server/tests/`, `node:test`)

- `GET /api/profil/u/:id/gorevler`:
  - admin → 200, üyenin tüm görevleri (aktif + tamamlanmış) döner.
  - non-admin → 403.
  - olmayan üye → 404.
- `PUT /:id/durum`:
  - `tamamlandi` → `tamamlanma_tarihi` dolar.
  - `tamamlandi`'dan başka duruma (geri alma) → `tamamlanma_tarihi` NULL olur.
  - `tamamlandi` → tekrar `tamamlandi` (üzerine yazma) → `tamamlanma_tarihi` *yeni*
    zamanla güncellenir (eski değeri korumaz).
- `GET /` (Kanban):
  - 1 günden eski tamamlanmış görev panoda **gelmez**.
  - 1 gün içinde tamamlanmış görev panoda **gelir**.
  - aktif görevler her zaman gelir.
- Test kullanıcıları `'admin'` dışında adlandırılır (seed çakışması — bkz. CLAUDE.md §5).

## 7. Kapsam Dışı (YAGNI)

- Ayrı `gorev_log` tablosu (gerek yok — `gorevler` yeterli).
- Gerçek zamanlı panodan düşme (sayfa yenilemede sorgu hallediyor).
- Tamamlanma tarihini geçmişe dönük backfill (eski tamamlananlar log'da NULL tarihle yeterli).
