# CLAUDE.md — Proje Hafızası

Bu dosya, gelecekteki Claude Code oturumları için proje hafızasıdır. Kod, değişken ve
fonksiyon adları **Türkçe** yazılır; bu dile sadık kal.

---

## 1. Proje Özeti

Bir **ekip / üye yönetim sistemi** (Elektronik Harp yarışması ekibi için "ED Sistem").
Üyeler, gruplar, görevler, kaynaklar, forum arşivi, harita, pano, yardım talepleri ve
admin yönetimi içerir. Çok katmanlı bir yetki hiyerarşisi vardır.

**Teknoloji yığını:**
- **Backend:** Node.js + Express 5 (CommonJS, `server/`), `better-sqlite3` (senkron SQLite)
- **Auth:** JWT (`jsonwebtoken`) + `bcryptjs`
- **Dosya yükleme:** `multer`, statik servis imzalı URL ile korunur
- **Forum arşivi:** IMAP (`imapflow` + `mailparser`) ile Gmail/Google Groups senkronu
- **Frontend:** React (`client/`, Create React App tabanlı), PWA (service worker, offline)
- **E2E:** Playwright (kök dizin)

---

## 2. Dizin Yapısı

```
yonetim-sistemi/
├── package.json            # Sadece E2E (Playwright) script'leri ve bağımlılığı
├── server/                 # Backend (CommonJS)
│   ├── index.js            # Giriş noktası: app + init() + backup/forum zamanlayıcı + listen
│   ├── app.js              # createApp() — middleware ve route mount'ları (test edilebilir)
│   ├── routes/             # Express router'ları (her biri bir API alanı)
│   ├── middleware/         # auth, apiEnvelope, rateLimit, uploadAuth, requestLogger
│   ├── utils/              # ustAdmin, grupUtils, uploadSign — yetki/iş mantığı yardımcıları
│   ├── db/                 # database.js (şema+seed+init), backup.js, forumArsivi.js
│   ├── services/           # forumImap.js (IMAP senkron servisi)
│   ├── scripts/            # backup-db.js, restore-db.js (CLI)
│   ├── tests/              # node:test test dosyaları + helpers.js
│   └── uploads/            # Yüklenen dosyalar (imzalı URL ile servis edilir)
├── client/                 # Frontend (React)
│   └── src/
│       ├── pages/          # Sayfalar (Panel, Gorevler, Harita, Admin, ...)
│       ├── pages/admin/    # Admin alt sekmeleri (GruplarSekmesi, ...)
│       ├── components/     # Layout, KorunanRota, Avatar, StyledName, ForumMarkdown, ...
│       ├── context/        # AuthContext.js (oturum/kullanıcı state)
│       ├── api/client.js   # API istemcisi
│       └── utils/          # ustAdmin, misafirYetkileri, uploadUrl, tarih, kullaniciEtiketi
└── tests/ veya e2e/        # Playwright spec'leri
```

---

## 3. Mimari

**Backend katmanları:** `routes/` → `middleware/` → `db/` (better-sqlite3 prepared statements).

`server/app.js` içindeki `createApp()` şunları sırayla kurar:
1. `cors` (origin: localhost:3000/3001), `express.json()`
2. `requestLogger` → `apiEnvelope`
3. `/uploads` statik servisi `uploadAuth` ile korunur (imzalı URL)
4. `/api/*` route mount'ları

**Mount edilen route'lar** (hepsi `/api/` önekli, `uploads` ve `health` hariç korumalı):
`uploads, health, auth, basvuru, roller, gruplar, grubum, uyeler, gorevler, harita,
ortak-egitim, pano, yardim, kaynaklar, duyurular, admin, profil, guncellemeler, forum`.

**API zarfı (`middleware/apiEnvelope.js`)** — yalnızca `/api` yolları için `res.json`'u sarar:
- Başarılı (`<400`): `{ success: true, data: <body> }` (body zaten `success:true` ise dokunmaz)
- Hata (`>=400`): `{ success: false, data: null, error: { message }, hata: message, ...ekstra }`

Route handler'lar hatalarda `res.status(4xx).json({ hata: '...' })` döner; zarf bunu standart
biçime çevirir. **Yeni kod hata mesajını `hata` alanıyla döndürmeli.**

`index.js` ayrıca: `init()` çağırır, `BACKUP_ON_START=1` ise başlangıç yedeği alır, periyodik
yedekleme ve (opsiyonel) forum IMAP senkronunu zamanlar, `PORT` (vars. 5000) üzerinde dinler.

---

## 4. Yetkilendirme Modeli (KRİTİK)

İki ayrı eksen vardır: **global admin hiyerarşisi** ve **grup içi roller**.

### Global admin hiyerarşisi (`server/utils/ustAdmin.js`)

`kullanicilar` tablosunda bayraklar: `admin`, `ana_admin`, `baba_admin` (hepsi INTEGER 0/1).

- **admin** — temel yönetici yetkisi. `middleware/auth.js → adminMiddleware` kontrol eder.
- **ana_admin** veya **baba_admin** = **üst düzey admin** → `ustAdminMi(kullanici)` `true` döner.
  `anaAdminMiddleware` bu kontrolü yapar (üst admin yetkisi gerektiren endpoint'ler için).
- **baba_admin** — en üst seviye, devredilemez kök yetki. Belirli kullanıcı adlarına bağlıdır:
  - Varsayılan baba admin kullanıcı adları: `kurucu`, `Kurucu`
  - `BABA_ADMIN_KULLANICILAR` env'i ile (virgülle) override edilir; eşleştirme küçük/büyük
    harf duyarsız.
  - Geriye uyumluluk: `BABA_ADMIN_EPOSTA` ile aynı e-postaya sahip aktif hesap da baba admin
    sayılır.
  - `babaAdminSenkronize()` (`db/database.js init()` içinden çağrılır) `baba_admin` bayrağını
    yeniden hesaplar.
- **Ana admin devri** baba admin hesabına **asla verilmez** (`anaAdminDevredilebilirMi` →
  `baba_admin` ise `false`). Baba admin ve ana admin farklı kişiler olarak tasarlanmıştır.

Yardımcılar: `ustAdminMi`, `anaAdminMi`, `babaAdminMi`, `babaAdminEposta`,
`babaAdminKullanicilar`, `babaAdminEpostaRezerveMi`, `anaAdminDevredilebilirMi`,
`babaAdminSenkronize`.

### Grup içi roller (`server/utils/grupUtils.js`)

`grup_uyelikleri.grup_rolu` ∈ `{ 'lider', 'mentor', 'uye' }` (`GRUP_ROLLERI` set'i ile doğrulanır).
- `grupYonetebilir(kullanici, grupId, db)` → global `admin` ise **true**, değilse üyenin
  o gruptaki rolü `lider` ise true.
- `birincilGrup` — kullanıcının birden çok grubu olabilir; `birincil=1` olan ana grubudur
  (`birincilGrupAyarla`, `birincilGrupId`).
- Diğer: `liderOlduguGruplar`, `grupUyeIdleri`, `gorevOlusturabilir`.

### Kimlik doğrulama (`server/middleware/auth.js`)

- `authMiddleware` — `Authorization: Bearer <token>` başlığını doğrular (`JWT_SECRET`),
  `kullanicilar`'dan aktif kullanıcıyı çeker, `req.kullanici`'ya koyar. En fazla 5 dakikada bir
  `son_giris` günceller.
- `adminMiddleware` — `req.kullanici.admin` ister.
- `anaAdminMiddleware` — `ustAdminMi(req.kullanici)` ister.

### İmzalı dosya koruması (`utils/uploadSign.js` + `middleware/uploadAuth.js`)

`/uploads` altındaki dosyalar **session JWT'si ile değil**, kısa ömürlü **HMAC imzalı URL** ile
korunur (`?exp=&sig=`).
- `imzaUret(yol, ttlSn=300)` → `{ exp, sig }`. İmza **tek dosya yoluna** scope'lu; sızsa bile
  hesap ele geçmez, sadece o dosyaya süre dolana kadar erişim verir.
- `imzaDogrula(yol, exp, sig)` → süre + sabit-zamanlı (`timingSafeEqual`) imza kontrolü.
- Kanonik yol: `req.baseUrl + req.path` (ör. `/uploads/kaynaklar/dosya.pdf`).
- İmza sırrı: `UPLOAD_SIGN_SECRET`, yoksa `JWT_SECRET`'a düşer.
- `uploadAuth` sadece GET/HEAD'e izin verir, `Referrer-Policy: no-referrer` ekler.

---

## 5. Veritabanı (`server/db/database.js`)

`better-sqlite3` (senkron). DB yolu `DB_PATH` env'inden alınır. `database.js` şunları sağlar:
`db` (bağlantı), `init()` (şema oluşturur + migration + seed yapar).

**Ana tablolar:** `kullanicilar`, `gruplar`, `grup_uyelikleri`, `roller`, `gorevler`,
`pano_notlari`, `pano_reaksiyonlari`, `yardim_talepleri`, `kaynaklar`, `kaynak_dosyalari`,
`duyurular`, `yorumlar` (+ forum arşivi, harita, bildirim vb. ilgili tablolar).

**Migration deseni:** `init()`, `PRAGMA table_info(...)` ile mevcut kolonları okuyup eksik
kolonları `ALTER TABLE ... ADD COLUMN` ile ekler (örn. `ana_admin`, `baba_admin`, `misafir`,
`misafir_yetkiler`, `eposta`, `isim_renk`, `isim_efekt`, `github_url`, `linkedin_url`).
Yeni kolon eklerken bu deseni izle.

### ⚠️ Seed davranışı — DİKKAT

`init()`, kullanıcı yoksa **varsayılan admin'i seed eder**:
- `kullanici_adi = 'admin'`, `isim = 'Admin'`, `admin=1`, `aktif=1`.
- Şifre **`SEED_ADMIN_PASSWORD`** env'inden gelir. **Bu env tanımlı değilse `init()` hata
  fırlatır** ("SEED_ADMIN_PASSWORD tanımlı değil ...").

> **TESTLERDE UYARI:** `init()` her zaman `'admin'` kullanıcı adını seed eder. Testlerde
> `kullaniciEkle({ kullanici_adi: 'admin' })` **kullanma** — UNIQUE çakışması olur. Test
> kullanıcılarına farklı adlar ver (örn. `lider1`, `uye1`). Var olan seed admin'le giriş yapmak
> istersen `SEED_ADMIN_PASSWORD` (helpers'ta vars. `'test-seed-pass'`) ile `'admin'` olarak giriş yap.

---

## 6. Geliştirme Komutları

**Backend (`server/`):**
```bash
npm install            # bağımlılıkları kur
npm run dev            # nodemon ile geliştirme sunucusu (index.js)
npm start              # production: node index.js
npm test               # node --test tests/*.test.js  (yerleşik node:test runner)
npm run backup         # node scripts/backup-db.js   — DB + uploads yedeği (tar)
npm run restore        # node scripts/restore-db.js  — yedekten geri yükle
```

**Frontend (`client/`):** standart CRA (`npm start`, `npm test`, `npm run build`).

> **Lint/format:** Ayrı bir lint/format komutu **yoktur**. Sadece `client/` CRA'nın yerleşik
> `react-app` ESLint config'ini (`package.json → eslintConfig`) build/test sırasında uygular.
> Backend'de linter kurulu değil — yeni araç eklemeden mevcut stile (Türkçe adlar, CommonJS) uy.

**E2E (kök dizin):**
```bash
npm run test:e2e       # playwright test
npm run test:e2e:ui    # playwright test --ui
```

**Yedekleme (`db/backup.js`):** DB + `uploads/` dizinini tar arşivine alır; restore path
traversal'a karşı korumalıdır ve geri yüklemeden önce `*.pre-restore-*.bak` ön yedeği alır.
Periyodik yedek `BACKUP_INTERVAL_HOURS`, sayısı `BACKUP_MAX_COUNT`, dizini `BACKUP_DIR` ile
ayarlanır.

---

## 7. Test Konvansiyonları

- **Runner:** Yerleşik `node:test` (`node --test tests/*.test.js`). Harici test çatısı yok.
- **İzolasyon:** `tests/helpers.js` her process için `os.tmpdir()` altında **geçici bir SQLite
  DB** oluşturur (`DB_PATH` ayarlar). `node --test` her dosyayı **ayrı process**'te çalıştırdığı
  için her test dosyası kendi izole DB'sine sahiptir.
- **Türkçe** açıklamalar ve **AAA** (Arrange-Act-Assert) deseni kullan.

**`tests/helpers.js` API'si:**
| Fonksiyon | Açıklama |
|-----------|----------|
| `kurulum()` | `db/database` ve `app` require önbelleğini temizler, yeniden yükler, `init()` çağırır. Her testin başında çağrılır. |
| `kullaniciEkle({ isim, kullanici_adi, sifre, admin, rol_id, ilk_giris })` | Doğrudan DB'ye kullanıcı ekler (bcrypt hash'li), `lastInsertRowid` döner. |
| `dinleyiciBaslat(app)` | `app.listen(0)` ile rastgele portta dinleyici başlatır (Promise<server>). |
| `istek(server, yol, options)` | `fetch` ile `http://127.0.0.1:<port><yol>` isteği atar. |
| `girisYap(server, kullanici_adi, sifre)` | `/api/auth/giris`'e POST atar, `{ response, token, kullanici }` döner. |
| `jsonYanit(response)` | API zarfını açar: `success:true` ise `.data`'yı, değilse ham gövdeyi döner. |
| `authHeader(token)` | `{ Authorization: 'Bearer <token>' }` üretir. |
| `temizlik()` | DB bağlantısını kapatır, geçici dizini siler. Her testin sonunda çağrılır. |
| `createApp` (getter) | `app.createApp` (kurulum sonrası erişilebilir). |

Helpers ayrıca yükleme anında test env'lerini ayarlar: `JWT_SECRET='test-secret'`,
`JWT_EXPIRES_IN='1h'`, `SEED_ADMIN_PASSWORD='test-seed-pass'`.

---

## 8. Ortam Değişkenleri

> Değerleri ASLA bu dosyaya yazma. `server/.env` içinde tutulur (`server/.env.example` örnektir).

| Değişken | Amaç |
|----------|------|
| `JWT_SECRET` | JWT imzalama sırrı (zorunlu). |
| `JWT_EXPIRES_IN` | Token ömrü (örn. `1h`). |
| `SEED_ADMIN_PASSWORD` | Varsayılan `admin` kullanıcısının seed şifresi. **Tanımlı olmazsa `init()` hata verir.** |
| `DB_PATH` (alt. `DATABASE_PATH`) | SQLite DB dosya yolu. |
| `UPLOAD_SIGN_SECRET` | İmzalı upload URL'leri için HMAC sırrı (yoksa `JWT_SECRET`'a düşer). |
| `PORT` | Sunucu portu (vars. 5000). |
| `NODE_ENV` | Ortam (development/production/test). |
| `BABA_ADMIN_KULLANICILAR` | Baba admin kullanıcı adları (virgülle; vars. `kurucu,Kurucu`). |
| `BABA_ADMIN_EPOSTA` | Geriye uyumlu baba admin e-postası. |
| `BACKUP_ON_START` | `1` ise başlangıçta yedek alır. |
| `BACKUP_INTERVAL_HOURS` / `BACKUP_MAX_COUNT` / `BACKUP_DIR` | Periyodik yedekleme ayarları. |
| `MIGRATE_ADMIN_PASSWORD` | Migration/admin şifre işlemleri için. |
| `FORUM_SENKRON_SAAT` | >0 ise forum IMAP senkronunu kaç saatte bir çalıştıracağı. |
| `FORUM_GMAIL` / `FORUM_GMAIL_APP_SIFRE` | Forum IMAP için Gmail kimlik bilgileri. |
| `FORUM_LIST_ID` / `FORUM_GRUP_URL` | Google Groups liste/grup tanımı. |
| `GITHUB_TOKEN` (alt. `GH_TOKEN`) | GitHub güncelleme akışı için PAT (private repo'lar için repo-read yetkisi). Sistem sekmesindeki depo/branch/commit görünümü kullanır. |
| `GITHUB_DEPOLAR` | İzlenecek depolar `sahip/repo:Etiket` (virgülle). Vars. `tarikskilic/yonetim-sistem:Yönetim Sistemi`. |
| `LOG_LEVEL` | Loglama seviyesi. |

---

## 9. Konvansiyonlar / Notlar

- **Dil:** Tüm kod Türkçe yazılır — değişken/fonksiyon adları (`kullanici`, `grupYonetebilir`,
  `imzaUret`), yorumlar, hata mesajları (`{ hata: '...' }`) ve commit mesajları Türkçe.
- **CommonJS:** Backend `require`/`module.exports` kullanır (`"type": "commonjs"`). ESM kullanma.
- **DB erişimi:** `better-sqlite3` senkrondur — `db.prepare(...).get/all/run(...)`. Kullanıcı
  girdisi her zaman **parametreli sorgu** ile geçilir (SQL injection'a karşı). String birleştirme
  ile sorgu kurma.
- **Hata mesajları:** Route'lar `res.status(4xx).json({ hata: '...' })` döndürür; `apiEnvelope`
  bunu standart zarfa çevirir. Frontend `jsonYanit`/api istemcisi zarfı açar.
- **Rate limit (`middleware/rateLimit.js`):** Bellek içi bucket'lı limiter. Hazır limit'ler:
  `girisLimiti` (15 dk / 10 istek), `basvuruLimiti` (60 dk / 5 istek). Yeni hassas endpoint'lere
  uygun limiter ekle.
- **Dosya yükleme güvenliği:** Yüklenen dosyalar imzalı URL ile servis edilir; frontend
  `utils/uploadUrl.js` / `uploadSign` ile imzalı bağlantı üretir. `localhost` URL'lerini
  hard-code etme.
- **Tuzaklar:**
  - Testlerde `'admin'` kullanıcı adını tekrar ekleme (seed çakışması — bkz. §5).
  - `init()` çağrılmadan `SEED_ADMIN_PASSWORD` env'i tanımlı olmalı.
  - `baba_admin` yetkisi kullanıcı adına/e-postaya bağlıdır ve devredilemez; yetki mantığını
    değiştirirken `ustAdmin.js`'i bozma.
  - Backend testleri için `node --test` her dosyayı ayrı process'te çalıştırır; modül seviyesi
    state (örn. rateLimit bucket'ları, DB bağlantısı) dosyalar arası paylaşılmaz.
