# ED Sistem — Ürün Gereksinim Dokümanı (PRD)

> Sürüm: 2.8 · Tarih: 2026-05-30
> Durum: **Kod hizalı** — özellik envanteri mevcut koddan doğrulanmıştır; `⚠️ ONAY GEREKLİ` etiketli kalemler ürün sahibi kararı bekler.
> Kaynak: `client/`, `server/`, `data/` — son senkron: 2026-05-30

---

## 0. Uygulama Durumu Özeti

| Durum | Açıklama |
|-------|----------|
| ✅ **Uygulandı** | Kodda çalışır durumda |
| 🟡 **Kısmi** | Temel akış var; eksik parça belirtilmiş |
| ❌ **Yok** | PRD gereksinimi tanımlı, kod yok |
| 🚫 **Kapsam dışı** | Bilinçli olarak bu sürümde yok |

### Öne çıkan güncellemeler (v2.1 → v2.2)

- **SEC-7** rate limiting: `/api/auth/giris` (10/15dk), `/api/basvuru` (5/saat)
- **SEC-6b** `/uploads` JWT koruması (header veya `?token=` query)
- **US-1 AC4** faz HTML 404 fallback (`FazIframe` HEAD kontrolü)
- **US-5 AC4** pano sabitleme: `PUT /pano/:id/sabit` + UI
- **Client UX** `KorunanRota` → `ilk_giris=1` redirect
- **Admin UI** toplu isim gizliliği (Sistem sekmesi)
- **OPS-4** `npm run backup` + opsiyonel `BACKUP_INTERVAL_HOURS`
- **OPS-6** sunucu testleri (`npm test` — auth, basvuru, uploads, validate)

### Öne çıkan güncellemeler (v2.2 → v2.3)

- **Ortak eğitim sunucu senkronu** — `data/ortak_egitim.json` + `/api/ortak-egitim`; localStorage otomatik migrasyon
- **Ekip ilerlemesi** — ortak eğitim tamamlanma sayısı (`ortak_tamamlanan/ortak_toplam`)
- **OPS-1** yapılandırılmış request logları (JSON satır; `LOG_LEVEL=quiet` ile kapatılır)
- **OPS-6** görev, harita ve ortak eğitim entegrasyon testleri (toplam 11 test)

### Öne çıkan güncellemeler (v2.3 → v2.4)

- **Gruplar (Faz 1)** — `gruplar`, `grup_uyelikleri` tabloları; `/api/gruplar`; Admin → Gruplar sekmesi; seed **Genel Ekip**
- **Terminoloji:** `roller` = eğitim rolü (SDR/RF vb.); `grup_rolu` = lider / mentor / uye
- **Grup kapsamı (Faz 2)** — `gorevler.grup_id`, `duyurular.grup_id`; admin global, grup lideri grup içi görev/duyuru
- **Duyuru modeli** — `GET /duyurular/aktif` → `{ global, grup }`; Panel'de iki duyuru bandı
- **Ekip ilerlemesi** — `GET /harita/ilerleme/ekip?grup_id=` filtre
- **Yardım bildirimi** — talep açılınca isteyenin birincil grubundaki üyelere gider (grup yoksa tüm ekip)
- **OPS-6** grup + Faz 2 entegrasyon testleri (toplam **22 test**)

### Öne çıkan güncellemeler (v2.4 → v2.5)

- **Grubum (Faz 3)** — `/grubum` sayfası; `GET /api/grubum` lider dashboard; sidebar linki (`grup_lider`)
- Lider paneli: metrikler, grup duyurusu, hızlı görev, üye ilerlemesi
- **Auth** — `/auth/ben` ve giriş yanıtında `grup_lider` bayrağı
- **OPS-6** grubum testleri (toplam **24 test**)

### Öne çıkan güncellemeler (v2.5 → v2.6)

- **OPS-2** tutarlı API zarfı — `{ success, data, error }`; hata yanıtlarında geriye dönük `hata` alanı korunur
- **Client** axios interceptor ile zarf otomatik açılır; mevcut `err.response.data.hata` kullanımı çalışır
- **OPS-3** `GET /api/health` (public) + `GET /api/admin/metrics` (istek sayacı, hata oranı, ort. süre)
- **OPS-6** zarf + health/metrics testleri (toplam **28 test**)
- **E2E** Playwright smoke testleri (`npm run test:e2e` — login, başvuru, health)

### Öne çıkan güncellemeler (v2.6 → v2.7)

- **OPS-4** yedek geri yükleme — `npm run restore`, `yedekListesi()`, WAL checkpoint; `backup.test.js`
- **PRIV-1 (kısmi)** — başvuruda `kvkk_onay` + `kvkk_onay_tarihi` sunucuda saklanır; onaysız başvuru 400
- **OPS-3** kullanım metrikleri — `/api/admin/metrics` içinde `toplam_uye`, `haftalik_aktif_uye`, `haftalik_aktif_oran`
- **E2E auth** — Playwright giriş başarı/hata testleri; `E2E_MODE=1` admin seed (`ilk_giris=0`, parola senkronu)
- **Client fix** — login 401 yanıtında otomatik `/login` redirect engellendi (hata mesajı görünür)
- **OPS-6** sunucu testleri (toplam **31 test**) + E2E (5 test: smoke + auth)

### Öne çıkan güncellemeler (v2.7 → v2.8)

- **PRD senkronu** — kod taraması ile hizalandı; iç tutarsızlıklar giderildi
- **US-18 Forum arşivi (kısmi)** — `forum_*` tabloları, FTS5 arama, `/api/forum`; IMAP senkron iskeleti + backlog script
- **Terminoloji netliği** — `grup_*` = çalışma ekibi; `forum_*` = Google Group e-posta arşivi (karıştırılmaz)
- **Düzeltmeler** — US-5 ✅, §4.1 AC4 fallback ✅, US numaralandırma (15→17), veri modeli + API tablosu güncellendi

---

## 1. Problem

Teknik bir çalışma grubu / ekip, üyelerini role göre (SDR/RF, Embedded/HW, AI/UI/Backend) yetiştirmeye çalışıyor ama:

- **İlerleme görünmüyor.** Kim hangi konuya geldi, kim takıldı belli değil; takip tablo/WhatsApp'a dağılmış durumda.
- **Yardımlaşma organize değil.** Bir üye takıldığında kime, nasıl ulaşacağı belirsiz; bilgi kayboluyor.
- **Onboarding dağınık.** Yeni katılan biri "nereden başlayacağım" sorusuna tek bir kaynaktan cevap alamıyor.
- **Koordinasyon araçları parçalı.** Görev, duyuru, kaynak, not farklı yerlerde; tek bir "ekip merkezi" yok.

**Çözüm:** Role bağlı eğitim yol haritası + ilerleme takibi + görev/yardım/pano/kaynak/duyuru akışını tek panelde birleştiren bir ekip yönetim platformu.

---

## 2. Personalar & Acı Noktaları

### 2.1 Ana Admin
- **Kim:** Ekibin kurucusu / birincil yönetici; tek `ana_admin=1` kullanıcı.
- **Acı noktaları:** Admin yetkisi dağıtımı kontrolsüz kalırsa güvenlik riski; devretme zorunluluğu.
- **İhtiyaç:** Admin atama/kaldırma, ana adminliği devretme, silinemez/deaktive edilemez koruma.

### 2.2 Admin / Mentor
- **Kim:** Ekibi yöneten, üye kabul eden, müfredatı belirleyen kişi (`admin=1`).
- **Acı noktaları:** "Kim geride kaldı?" sorusunu manuel kovalıyor; başvuruları dağınık yönetiyor; aynı kaynağı herkese tek tek atıyor.
- **İhtiyaç:** Tek ekranda ekip ilerlemesi, hızlı görev atama, merkezi duyuru, sistem durumu görünürlüğü.

### 2.3 Üye / Öğrenci
- **Kim:** Bir role atanmış, yol haritasını takip eden kişi.
- **Acı noktaları:** "Sırada ne var?" belirsiz; takıldığında yardım kanalı yok; yaptığı ilerleme görünmüyor (motivasyon kaybı).
- **İhtiyaç:** Net bir yol haritası, ilerlemeyi işaretleme, takılınca yardım isteyebilme, ekipten kopmama.

### 2.4 Başvuran (üye adayı)
- **Kim:** Ekibe katılmak isteyen dış kullanıcı.
- **İhtiyaç:** Giriş yapmadan başvurabilmek; başvuru durumunun belli olması.

---

## 3. Hedefler & Başarı Metrikleri  `⚠️ ONAY GEREKLİ`

> Aşağıdaki hedef değerleri **öneri**dir; ürün sahibi onaylamalı. Ölçüm altyapısı henüz yok (bkz. §9 Operasyon).

| Hedef | Metrik | Öneri hedef | Durum |
|-------|--------|-------------|-------|
| Üyeler aktif kalsın | Haftalık aktif kullanıcı / toplam üye | ≥ %70 | ❌ Ölçüm yok |
| Yol haritası işlesin | Üye başına aylık tamamlanan konu | ≥ 4 konu/ay | ❌ Ölçüm yok |
| Onboarding hızlansın | Başvuru → ilk konu tamamlama süresi | < 7 gün | ❌ Ölçüm yok |
| Yardımlaşma çalışsın | Açılan yardım talebinin kapanma oranı | ≥ %80, ort. < 48 saat | ❌ Ölçüm yok |
| Terk azalsın | 14 gün hareketsiz üye oranı | < %15 | ❌ Ölçüm yok |

**Kapsam dışı (Non-Goals):** Gerçek zamanlı sohbet/mesajlaşma, takvim entegrasyonu, mobil uygulama, çoklu organizasyon (multi-tenant) — bu sürümde yok.

---

## 4. Teknik Mimari

| Katman | Teknoloji |
|--------|-----------|
| Frontend | React 19, React Router 7, Tailwind 3, axios, react-hot-toast, lucide-react, date-fns (CRA) |
| Backend | Node.js, Express 5 |
| Veritabanı | SQLite (better-sqlite3, WAL) |
| Kimlik | JWT + bcryptjs |
| Dosya | multer (`/uploads`) |

- API base `/api` (`REACT_APP_API_URL`) · Backend `:5000` · Frontend `:3000`
- DB: `server/ed_sistem.db` (ilk çalıştırmada otomatik oluşur + seed)
- Müfredat: `data/*.json` + `client/public/harita/*.html` (11 faz dosyası)
- Statik araç: `client/public/eh_konfigurator.html` (iframe ile sunulur)
- Migration: ayrı klasör yok — `server/db/database.js` içinde `CREATE TABLE IF NOT EXISTS` + koşullu `ALTER TABLE`

### 4.1 Mimari Kararlar & Gerekçeler (ADR özeti)

| Karar | Gerekçe | Tradeoff / Risk |
|-------|---------|-----------------|
| **SQLite** (ayrı DB sunucusu değil) | Küçük ekip ölçeği; sıfır operasyon, tek dosya yedek | Yüksek eşzamanlı yazıda darboğaz (bkz. §7); yatay ölçekleme yok |
| **Yol haritası JSON dosyada, ilerleme DB'de** | Müfredat statik/versiyonlanabilir içerik; ilerleme kullanıcı-özel dinamik veri | İçerik düzenleme deploy gerektirir; `⚠️` admin'in UI'dan müfredat düzenleyememesi bilinçli mi netleştir |
| **`html_dosya` ile harici faz içeriği** | Zengin içeriği koddan ayırmak | Dosya yoksa `FazIframe` HEAD kontrolü + anlamlı fallback mesajı (US-1 AC4) ✅ |
| **`forum_*` vs `grup_*` ayrımı** | Google Group arşivi ile çalışma ekipleri farklı domain | İsim çakışması riski; arşiv modülü bilinçli olarak `forum_*` prefix kullanır |
| **`yorumlar` polimorfik (`kaynak_turu`+`kaynak_id`)** | Tek tablo ile çoklu varlığa yorum | **Risk:** FK yok → silmede uygulama katmanı temizliği gerekir. Görev/pano/yardım/kaynak silmede ✅ yapılıyor |

### 4.2 API Modülleri

| Prefix | Dosya | Açıklama |
|--------|-------|----------|
| `/api/auth` | `routes/auth.js` | Giriş, oturum, şifre değiştir |
| `/api/basvuru` | `routes/basvuru.js` | Başvuru (public) |
| `/api/roller` | `routes/roller.js` | Rol CRUD (admin) |
| `/api/uyeler` | `routes/uyeler.js` | Üye CRUD, profil alanları |
| `/api/gorevler` | `routes/gorevler.js` | Görevler + yorumlar |
| `/api/harita` | `routes/harita.js` | Yol haritası + ilerleme |
| `/api/pano` | `routes/pano.js` | Pano notları, reaksiyon, okunma |
| `/api/yardim` | `routes/yardim.js` | Yardım talepleri |
| `/api/kaynaklar` | `routes/kaynaklar.js` | Link/dosya kaynakları |
| `/api/duyurular` | `routes/duyurular.js` | Duyurular |
| `/api/admin` | `routes/admin.js` | Başvuru, istatistik, sistem durumu |
| `/api/profil` | `routes/profil.js` | Foto, aktiviteler, rozetler, bildirimler |
| `/api/guncellemeler` | `routes/guncellemeler.js` | Git commit log (admin) |
| `/api/ortak-egitim` | `routes/ortakEgitim.js` | Ortak eğitim ilerlemesi |
| `/api/gruplar` | `routes/gruplar.js` | Grup CRUD, üyelik, birincil grup |
| `/api/grubum` | `routes/grubum.js` | Grup lideri dashboard özeti |
| `/api/health` | `routes/health.js` | Public sağlık kontrolü |
| `/api/forum` | `routes/forum.js` | Google Group arşivi — FTS5 arama, konu listesi (auth zorunlu) |
| `/uploads/*` | static + JWT | Yüklenen dosyalar (auth zorunlu) |

---

## 5. Kullanıcı Rolleri & Yetkiler

| Rol | DB | Yetki |
|-----|-----|-------|
| **Ana Admin** | `ana_admin=1`, `admin=1` | Admin atama/kaldırma, ana admin devri; silinemez/deaktive edilemez (devretmeden) |
| **Admin** | `admin=1` | Üye/rol/başvuru/grup yönetimi, global görev/duyuru, admin paneli |
| **Grup lideri** | `grup_rolu=lider` | Kendi grubunda görev atama, grup duyurusu, grup bilgisi güncelleme |
| **Üye** | `admin=0` | Kendi yol haritası/görevleri/profili; pano/yardım/kaynak katılımı |
| **Başvuran** | — | Public `/basvuru` (giriş yok) |

**Eğitim rolü** (`rol_id` → `roller`): SDR/RF, Embedded/HW, AI/UI/Backend — `harita_dosya` ile müfredat dosyasına bağlanır.

**Grup rolü** (`grup_rolu` → `grup_uyelikleri`): `lider` | `mentor` | `uye`. Bir üyenin **birincil** grubu duyuru ve yardım bildirimi kapsamını belirler.

**Gizlilik:** `isim_gizli=1` → isim admin dışında maskelenir. Toplu toggle: `PUT /api/admin/gizlilik` + Admin → Sistem sekmesi UI ✅

**Route koruması:**
- Client: `KorunanRota` (JWT), `adminGerekli` (admin sayfaları), `liderGerekli` (`/grubum`)
- Server: `authMiddleware`, `adminMiddleware`, `anaAdminMiddleware`

**İlk giriş (SEC-1):** `ilk_giris=1` iken backend tüm endpoint'leri `/auth/ben` ve `/auth/sifre-degistir` dışında 403 döner. Client: `Login.js` + `KorunanRota` → `/profil?ilk=1`.

---

## 6. Fonksiyonel Gereksinimler (User Story + Kabul Kriterleri)

> Her özellik için **Durum** sütunu kod gerçeğini yansıtır.

### US-1 — Yol haritası ilerleme takibi ✅
**Bir üye olarak**, rolümün konularını tamamladıkça işaretleyebilmeliyim ki ilerlemem görünsün.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | `bekliyor → devam → tamamlandi` geçişleri; `konu_ilerlemesi` (kullanıcı+konu unique) | ✅ |
| AC2 | Tamamlamada `tamamlanma_tarihi` set edilir | ✅ |
| AC3 | Üye yalnızca kendi ilerlemesini değiştirebilir | ✅ |
| AC4 | `html_dosya` bulunamazsa anlamlı hata — boş/kırık ekran olmaz | ✅ HEAD kontrolü + fallback mesajı |
| AC5 | Harita sayfasından inline yardım talebi açılabilir | ✅ |

**Dosyalar:** `pages/Harita.js`, `routes/harita.js`, `data/*.json`, `client/public/harita/*.html`

---

### US-2 — Görev atama ✅
**Bir admin veya grup lideri olarak**, bir veya birden fazla üyeye son tarihli görev atayabilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Başlık + atanan üye zorunlu; açıklama ve `son_tarih` opsiyonel | ✅ |
| AC2 | Atanan üyelere bildirim düşer (`atanan_ids[]` çoklu atama) | ✅ |
| AC3 | Durum `bekliyor → devam → tamamlandi` | ✅ |
| AC4 | `son_tarih` geçmiş görevler listede vurgulu | ✅ |
| AC5 | Admin global görev; grup lideri yalnızca kendi grubuna (`grup_id` zorunlu) | ✅ |
| AC6 | Görev yorumları (polimorfik `yorumlar`) | ✅ |
| AC7 | Grup görevlerinde atanan üye grupta olmalı; listede grup rozeti | ✅ |

**Dosyalar:** `pages/Gorevler.js`, `pages/Admin.js`, `routes/gorevler.js`, `utils/grupUtils.js`

---

### US-3 — Başvuru akışı 🟡
**Bir aday olarak**, giriş yapmadan başvurabilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | İsim + e-posta zorunlu | ✅ |
| AC2 | Başvuru `bekliyor` durumuyla kaydedilir | ✅ |
| AC3 | Admin onayında kullanıcı hesabı oluşturulur; geçici şifre admin tarafından manuel girilir | 🟡 e-posta/otomatik iletim yok |
| AC4 | Aynı e-posta ile bekleyen başvuru engellenir | ✅ (yalnızca `bekliyor` durumu) |
| AC5 | E-posta format doğrulaması sunucu tarafında | ✅ |
| AC6 | Rate limiting | ✅ 5 istek/saat/IP |

**Form/UI alanları:** ad, e-posta, telefon, okul, birim, deneyim, motivasyon, KVKK onay kutusu.
**API'ye yazılan:** `isim`, `eposta`, `neden` (ek alanlar `neden` metnine birleştirilir).
**KVKK onayı:** client'ta zorunlu checkbox; sunucuda `kvkk_onay` (1/0) ve `kvkk_onay_tarihi` kaydedilir.

**Dosyalar:** `pages/Basvuru.js`, `routes/basvuru.js`, `pages/Admin.js`

---

### US-4 — Yardım talebi ✅
**Bir üye olarak**, bir konuda takıldığımda yardım talebi açabilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Konu başlığı zorunlu; faz/açıklama opsiyonel; talep `acik` açılır | ✅ |
| AC2 | Başka üye `yardimci_id` olarak üstlenebilir (`yardim_ediliyor`) | ✅ |
| AC3 | Talep kapatılınca `durum=kapandi`, `kapanma_tarihi` set edilir | ✅ |
| AC4 | Yeni talep birincil gruptaki diğer üyelere bildirim gönderir (grup yoksa tüm ekip) | ✅ |
| AC5 | Yardım yorumları | ✅ |

**Durum değerleri (kod):** `acik` → `yardim_ediliyor` → `kapandi`

**Dosyalar:** `pages/Yardim.js`, `routes/yardim.js`

---

### US-5 — Pano ✅
**Bir üye olarak**, ortak panoya not bırakabilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Not ekle (6 renk, max 500 karakter) | ✅ |
| AC2 | Reaksiyon (👍✅💡🔥 toggle) | ✅ |
| AC3 | Okunmamış sayısı + okunma takibi | ✅ |
| AC4 | Not sabitleme (`sabit=1`) | ✅ `PUT /pano/:id/sabit` + UI (sahip veya admin) |
| AC5 | Arama | ✅ |
| AC6 | Pano yorumları | ✅ |
| AC7 | Silme: sahibi veya admin | ✅ |

**Dosyalar:** `pages/Pano.js`, `routes/pano.js`

---

### US-6 — Kaynaklar ✅
**Bir üye olarak**, link veya dosya kaynağı ekleyebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | URL veya dosya yükleme (sürükle-bırak, çoklu dosya kuyruğu) | ✅ |
| AC2 | Kategori + açıklama | ✅ |
| AC3 | Dosya `/uploads` (50MB, uzantı whitelist) | ✅ |
| AC4 | Eklemede ekip bildirimi | ✅ |
| AC5 | Kaynak yorumları | ✅ |

**Dosyalar:** `pages/Kaynaklar.js`, `routes/kaynaklar.js`

---

### US-7 — Duyurular ✅
**Bir admin (global) veya grup lideri (grup) olarak**, aktif duyuru yayınlayabilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Global: tek aktif duyuru (`grup_id IS NULL`); grup: grup başına tek aktif | ✅ |
| AC2 | Panel üstünde genel + birincil grup duyurusu ayrı bandlarda | ✅ |
| AC3 | Grup lideri yalnızca kendi grubuna duyuru yayınlar | ✅ |

**Dosyalar:** `pages/Panel.js`, `pages/Admin.js`, `routes/duyurular.js`

---

### US-8 — Bildirimler ✅
**Bir üye olarak**, bildirimlerimi görebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Kullanıcıya özel bildirim listesi | ✅ |
| AC2 | Okundu işaretleme (tek + toplu) | ✅ |
| AC3 | Sidebar badge + 30sn polling | ✅ |
| AC4 | Push/e-posta bildirimi | 🚫 kapsam dışı |

**Dosyalar:** `pages/Bildirimler.js`, `routes/profil.js`

---

### US-9 — Profil ✅
**Bir üye olarak**, profilimi özelleştirebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Foto yükleme (2MB) veya preset avatar | ✅ |
| AC2 | Hakkında, isim rengi/efekti (10 efekt), isim gizleme | ✅ |
| AC3 | GitHub/LinkedIn URL | ✅ |
| AC4 | `/profil/:id` ekip profili görüntüleme | ✅ |
| AC5 | Rozetler (rozetler): tamamlanan konu, yardım, görev vb. | ✅ |
| AC6 | İlk giriş şifre değiştirme (`/profil?ilk=1`) | ✅ |

**Dosyalar:** `pages/Profil.js`, `pages/ProfilGoruntule.js`, `components/StyledName.js`, `routes/profil.js`

---

### US-10 — Ekip İlerlemesi ✅
**Bir üye olarak**, ekibin genel ilerlemesini görebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Üye başına tamamlanma yüzdesi | ✅ |
| AC2 | Gizlilik maskesi (`isim_gizli`) | ✅ |
| AC3 | Profil linki | ✅ |
| AC4 | Grup filtresi (`?grup_id=`) | ✅ |

**Dosyalar:** `pages/EkipIlerlemesi.js`, `routes/harita.js` (`/ilerleme/ekip`)

---

### US-11 — Ortak Eğitim ✅
**Bir üye olarak**, role bağlı olmayan ortak konuları takip edebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | 6 ortak konu listelenir (`data/ortak_egitim.json`) | ✅ |
| AC2 | İlerleme sunucuya kaydedilir (`konu_ilerlemesi`, `harita_dosya=ortak_egitim.json`) | ✅ |
| AC3 | Ekip genelinde görünürlük | ✅ ekip ilerlemesi + `/api/ortak-egitim/ilerleme/ekip` |
| AC4 | Eski localStorage verisi migrasyonu | ✅ ilk yüklemede otomatik |

**Dosyalar:** `pages/OrtakEgitim.js`, `routes/ortakEgitim.js`, `data/ortak_egitim.json`

---

### US-12 — EH Konfigüratör ✅
**Bir üye olarak**, Embedded/HW topoloji aracına erişebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | `/eh-konfigurator` sayfası iframe ile statik HTML sunar | ✅ |
| AC2 | Backend entegrasyonu / ilerleme kaydı | 🚫 bilinçli olarak yok (statik araç) |

**Dosyalar:** `pages/EhKonfigurator.js`, `client/public/eh_konfigurator.html`

---

### US-13 — Admin Paneli ✅
**Bir admin olarak**, ekibi tek yerden yönetebilmeliyim.

| Sekme | Özellik | Durum |
|-------|---------|-------|
| Başvurular | Bekleyen başvurular, onay/red | ✅ |
| Üyeler | CRUD, admin/ana_admin, aktif/pasif | ✅ |
| Roller | CRUD (üyeli rol silinemez) | ✅ |
| Görevler | Oluştur, çoklu atama, opsiyonel grup | ✅ |
| Duyurular | Global yayınla/kaldır; grup duyuruları listele | ✅ |
| Gruplar | CRUD, üye ekle/çıkar, grup rolü, birincil grup | ✅ |
| Sistem | Uptime, bellek, disk, git branch/commit, gizlilik | ✅ |

**Dosyalar:** `pages/Admin.js`, `pages/admin/GruplarSekmesi.js`, `routes/admin.js`, `routes/gruplar.js`

---

### US-14 — Güncellemeler (Git Log) ✅
**Bir admin olarak**, son kod değişikliklerini görebilmeliyim.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Son 20 git commit listelenir | ✅ |
| AC2 | Sunucuda `.git` klasörü gerekir | ✅ (prod'da deploy yapılandırmasına bağlı) |

**Dosyalar:** `pages/Guncellemeler.js`, `routes/guncellemeler.js`

---

### US-15 — Yorum bütünlüğü 🟡
| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Kaynak silindiğinde bağlı `yorumlar` temizlenir | ✅ görev, pano, yardım, kaynak |
| AC2 | DB seviyesinde FK+CASCADE | ❌ uygulama katmanında |

**Dosyalar:** ilgili `routes/*.js` delete handler'ları, `components/YorumBolumu.js`

---

### US-16 — Gruplar ✅
**Bir admin olarak**, üyeleri alt gruplara ayırabilmeliyim; **grup lideri** kendi grubunu yönetebilmelidir.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Admin grup oluşturur, üye ekler, `grup_rolu` atar | ✅ |
| AC2 | Seed **Genel Ekip**; üyeliksiz aktif kullanıcılar otomatik atanır | ✅ |
| AC3 | Grup lideri grup bilgisini günceller | ✅ |
| AC4 | `/grubum` lider mini-dashboard | ✅ |

**Dosyalar:** `pages/Grubum.js`, `pages/admin/GruplarSekmesi.js`, `routes/gruplar.js`, `routes/grubum.js`

---

### US-17 — Aktiviteler ✅
| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | Başvuru, görev, konu, pano, yardım, duyuru, üye ekleme loglanır | ✅ |
| AC2 | Panel aktivite feed'i | ✅ (`/profil/aktiviteler`, yetim kayıt filtresi) |

---

### US-18 — Forum arşivi (Google Group) 🟡
**Bir üye olarak**, yarışma Google Group konuşmalarında arama yapabilmeliyim ki geçmiş bilgiye tek yerden ulaşayım.

| AC | Açıklama | Durum |
|----|----------|-------|
| AC1 | `forum_konulari` + `forum_mesajlari` + FTS5 (`forum_mesajlari_fts`) şeması | ✅ |
| AC2 | `GET /api/forum/ara`, `/konular`, `/konular/:id` (auth zorunlu) | ✅ |
| AC3 | IMAP ile periyodik senkron (`FORUM_SENKRON_SAAT` env) | 🟡 kod var; `imapflow`/`mailparser` bağımlılıkları henüz `package.json`'da yok |
| AC4 | Tek seferlik backlog çekici (`scripts/forum-backlog.js`) | 🟡 iskelet; Groups selektörleri canlı sayfada oturtulmalı |
| AC5 | Frontend arama sayfası (`/forum`) | ✅ |
| AC6 | Unit/entegrasyon testleri | ❌ |

**Terminoloji:** `forum_*` = Google Group e-posta arşivi. `grup_*` = çalışma ekipleri — karıştırılmaz.

**Tasarım dokümanı:** `docs/superpowers/specs/2026-05-30-forum-arsivi-design.md`

**Dosyalar:** `db/forumArsivi.js`, `routes/forum.js`, `services/forumImap.js`, `scripts/forum-backlog.js`

---

## 7. Fonksiyonel Olmayan Gereksinimler (NFR)

> Ölçek değerleri `⚠️ ONAY GEREKLİ` — proje verisinde küçük ekip (~3–10 kişi) görünüyor.

| Boyut | Hedef / Sınır | Durum |
|-------|---------------|-------|
| **Ölçek** | ≤ ~50 kayıtlı üye, ≤ ~15 eşzamanlı aktif kullanıcı | ⚠️ varsayım |
| **Eşzamanlılık** | better-sqlite3 + WAL: yazma serileştirilir | ✅ |
| **Performans** | API p95 < 300 ms; LCP < 2.5 s | ❌ ölçülmedi |
| **Erişilebilirlik** | Klavye + kontrast (WCAG AA hedef) | 🟡 kısmi |
| **Tarayıcı** | Son sürüm Chrome/Firefox/Safari | ✅ hedef |

---

## 8. Güvenlik & Gizlilik Gereksinimleri

### 8.1 Kimlik & Erişim

| ID | Gereksinim | Durum |
|----|------------|-------|
| **SEC-1** | İlk giriş zorunlu şifre değişimi: `SEED_ADMIN_PASSWORD` env zorunlu, seed `ilk_giris=1`, backend 403 enforcement | ✅ **Çözüldü** |
| **SEC-2** | Şifre min 6 karakter, bcrypt cost ≥ 10 | ✅ |
| **SEC-3** | JWT `JWT_SECRET` env'den | ✅ |
| **SEC-4** | Korunan ve admin endpoint'ler sunucu tarafında yetki kontrolü | ✅ |
| **SEC-4b** | `ana_admin` devri ve admin atama koruması | ✅ |

**SEC-1 prod migration:** Mevcut deploy'larda `server/scripts/fix-admin-ilk-giris.js` çalıştırılmalı.

### 8.2 Girdi & Dosya

| ID | Gereksinim | Durum |
|----|------------|-------|
| **SEC-5** | Sunucu tarafı girdi doğrulaması | 🟡 e-posta ✅; diğer alanlar kısmi |
| **SEC-6** | Dosya tip/boyut sınırı | ✅ profil 2MB, kaynak 50MB |
| **SEC-6b** | `/uploads` erişim kontrolü | ✅ JWT (Authorization veya `?token=`) |
| **SEC-7** | Rate limiting (`/login`, `/basvuru`) | ✅ |

### 8.3 KVKK / Kişisel Veri  `⚠️ ONAY GEREKLİ`

Sistem kişisel veri topluyor: e-posta, profil fotoğrafı, "hakkında" metni, isim.

| ID | Gereksinim | Durum |
|----|------------|-------|
| **PRIV-1** | Açık rıza / aydınlatma metni | 🟡 client checkbox + sunucuda `kvkk_onay` kaydı; tam politika yok |
| **PRIV-2** | Veri saklama süresi ve silme/anonimleştirme | ❌ |
| **PRIV-3** | Veri sahibi erişim/silme talebi | ❌ |
| **PRIV-4** | Yedeklerde kişisel veri koruması | ❌ |

---

## 9. Operasyon

| ID | Gereksinim | Durum |
|----|------------|-------|
| **OPS-1** | Yapılandırılmış loglama | ✅ JSON request log (`middleware/requestLogger.js`) |
| **OPS-2** | Tutarlı API hata zarfı `{ success, data, error }` | ✅ middleware + client interceptor; `hata` geriye dönük |
| **OPS-3** | Monitoring + §3 metrik event takibi | 🟡 `/api/health`, `/api/admin/metrics` (istek + kullanım); §3 hedef ölçümü yok |
| **OPS-4** | SQLite otomatik yedek + geri yükleme testi | ✅ `npm run backup` / `npm run restore` + opsiyonel zamanlanmış yedek |
| **OPS-5** | Deployment / CI dokümantasyonu | 🟡 canlı: `(canlı sunucu — kapatıldı)` |
| **OPS-6** | Kritik akış testleri (auth, görev, ilerleme) | ✅ 31 test (`npm test`) + Playwright E2E (`npm run test:e2e` — 5 test) |

---

## 10. Veri Modeli (Özet)

**Tablolar:** `roller`, `kullanicilar`, `basvurular`, `gorevler`, `gruplar`, `grup_uyelikleri`, `konu_ilerlemesi`, `aktiviteler`, `bildirimler`, `pano_notlari`, `pano_okunma`, `pano_reaksiyonlari`, `yardim_talepleri`, `kaynaklar`, `duyurular`, `yorumlar`, `forum_konulari`, `forum_mesajlari`, `forum_mesajlari_fts` (FTS5 virtual), `forum_meta`

**Grup kolonları:** `gorevler.grup_id`, `duyurular.grup_id` (nullable FK → `gruplar`)

**Başvuru kolonları:** `basvurular.kvkk_onay`, `basvurular.kvkk_onay_tarihi`

**`kullanicilar` önemli kolonlar:** `admin`, `ana_admin`, `rol_id`, `profil_foto`, `hakkinda`, `isim_renk`, `isim_efekt`, `isim_gizli`, `github_url`, `linkedin_url`, `aktif`, `ilk_giris`

**`yardim_talepleri.durum`:** `acik` | `yardim_ediliyor` | `kapandi`

**`yorumlar.kaynak_turu`:** `gorev` | `pano_notu` | `yardim` | `kaynak`

**Müfredat (DB dışı):** `data/sdr_rf.json`, `data/embedded_hw.json`, `data/ai_ui_backend.json`, `data/ortak_egitim.json`

> Tam şema: `server/db/database.js`

---

## 11. Sayfa Haritası

| Rota | Sayfa | Erişim | Durum |
|------|-------|--------|-------|
| `/login` | Giriş | Herkes | ✅ |
| `/basvuru` | Başvuru | Herkes | ✅ |
| `/panel` | Ana panel (varsayılan `/`) | Üye | ✅ |
| `/harita` | Eğitim yol haritası | Üye | ✅ |
| `/ekip-ilerlemesi` | Ekip ilerleme panosu | Üye | ✅ |
| `/ortak-egitim` | Ortak eğitim | Üye | ✅ |
| `/eh-konfigurator` | EH topoloji aracı | Üye | ✅ |
| `/gorevler` | Görevler | Üye | ✅ |
| `/grubum` | Grup lider dashboard | Grup lideri | ✅ |
| `/pano` | Ortak pano | Üye | ✅ |
| `/yardim` | Yardım talepleri | Üye | ✅ |
| `/kaynaklar` | Kaynaklar | Üye | ✅ |
| `/bildirimler` | Bildirimler | Üye | ✅ |
| `/profil` | Kendi profilim | Üye | ✅ |
| `/profil/:id` | Üye profili | Üye | ✅ |
| `/admin` | Admin paneli (7 sekme) | Admin | ✅ |
| `/guncellemeler` | Git commit geçmişi | Admin | ✅ |
| `/forum` | Google Group arşivi arama | Üye | ✅ |

**Sidebar:** okunmamış pano, bildirim badge'leri, bekleyen başvuru sayısı (admin), grup lideri → `/grubum` linki.

---

## 12. Kurulum

```bash
cd server && npm install && cp .env.example .env   # JWT_SECRET, SEED_ADMIN_PASSWORD doldur
cd server && npm run dev                           # http://localhost:5000
cd client && npm install && npm start            # http://localhost:3000
npm install && npm run test:e2e                  # Playwright E2E (smoke + auth)
```

**Env — `server/.env`:** `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `SEED_ADMIN_PASSWORD`, `BACKUP_ON_START`, `BACKUP_INTERVAL_HOURS`, `LOG_LEVEL`
**Env — forum arşivi (opsiyonel):** `FORUM_GMAIL`, `FORUM_GMAIL_APP_SIFRE`, `FORUM_LIST_ID`, `FORUM_SENKRON_SAAT`, `FORUM_GRUP_URL` (backlog script)
**Env — E2E:** `E2E_MODE=1`, `SEED_ADMIN_PASSWORD=e2e-test-pass`, `DB_PATH=server/e2e-test.db` (Playwright otomatik ayarlar)
**Env — `client/.env`:** `REACT_APP_API_URL` (örn. `http://localhost:5000/api`)

**Yedek / geri yükleme:**
```bash
cd server && npm run backup                        # manuel yedek
cd server && npm run restore -- backups/ed_sistem-....db
```

**Prod migration (SEC-1):**
```bash
node server/scripts/fix-admin-ilk-giris.js
# opsiyonel: MIGRATE_ADMIN_PASSWORD=... ile parola sıfırlama
```

---

## 13. Açık Konular (Karar Bekleyenler)

### Ürün kararları `⚠️ ONAY GEREKLİ`
- §3 metrik hedefleri ve §7 ölçek varsayımları
- Başvuru onayında geçici şifre iletim akışı (e-posta vs manuel)
- Müfredatın (harita JSON) admin UI'dan düzenlenememesi bilinçli tasarım mı?
- KVKK saklama/silme politikası (§8.3)

### Teknik borç / eksikler (kalan)

| # | Konu | Durum |
|---|------|-------|
| 1 | Tutarlı API hata zarfı `{ success, data, error }` | ✅ |
| 2 | Monitoring / metrik toplama (§3 hedefleri) | 🟡 `/api/admin/metrics` + kullanım metrikleri |
| 3 | Yedek geri yükleme runbook | ✅ `npm run restore` |
| 4 | E2E testleri (Playwright) | ✅ smoke + auth (5 test) |
| 5 | KVKK backend politikası (PRIV-2–4) | ❌ ürün kararı |
| 6 | Forum arşivi — `imapflow`/`mailparser` bağımlılıkları | ❌ |
| 7 | Forum arşivi — backlog selektörleri + unit test | 🟡 |
| 8 | Forum arşivi — frontend `/forum` sayfası | ❌ sonraki faz |

~~Ortak eğitim sunucu senkronu~~ ✅ · ~~Görev/harita testleri~~ ✅ · ~~Request logging~~ ✅ · ~~Gruplar Faz 1–3~~ ✅

### Operasyonel notlar
- **SEC-1 prod:** Mevcut deploy'larda `fix-admin-ilk-giris.js` çalıştırılmalı
- **Secret rotasyonu:** Prod'da `JWT_SECRET` ve `SEED_ADMIN_PASSWORD` operatör tarafından üretilmeli (`.env` gitignore'da)

---

## 14. Bileşen Envanteri (Referans)

| Bileşen | Dosya | Rol |
|---------|-------|-----|
| Layout | `components/Layout.js` | Shell, nav, badge'ler |
| KorunanRota | `components/KorunanRota.js` | Auth + admin gate |
| AuthContext | `context/AuthContext.js` | Oturum state |
| API client | `api/client.js` | Axios + JWT interceptor |
| YorumBolumu | `components/YorumBolumu.js` | Yeniden kullanılabilir yorum thread |
| StyledName | `components/StyledName.js` | İsim renk/efekt |
| Avatar | `components/Avatar.js` | Foto + preset avatar |
| Forum arşivi | `db/forumArsivi.js` | FTS5 şema, upsert, arama (backend only) |
