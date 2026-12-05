# Forum Arşivi — Google Groups konuşmalarını çek, arşivle, ara

**Tarih:** 2026-05-30
**Durum:** Onaylandı, uygulamaya hazır

## Amaç

`2026 ELEKTRONİK HARP YARIŞMASI` Google Group'undaki (`2026-elektronk-harp-yarimasi`)
konuşmaları yonetim-sistemi'ne çekip, SQLite + FTS5 ile **aranabilir bir arşiv**
oluşturmak. Grup herkese açık değil — erişim için üyelik/giriş gerekir.

## Yaklaşım: Hibrit (C)

İki besleme kaynağı, ortak DB/arama katmanı:

1. **Backlog (tek seferlik):** Playwright kalıcı profil ile, bir kez elle Google
   girişi yapılır; script eski konuları gezip mesajları çeker. Konu anahtarı = konu URL'si.
2. **Günlük belkemiği (periyodik):** Grup e-postaları özel bir Gmail kutusuna
   abone edilir; IMAP ile yeni mesajlar çekilir, thread kurulur. Konu anahtarı =
   `references[0]` (thread kökü message-id).

Geçiş anında aynı thread iki kaynaktan iki konu satırı olabilir — arama açısından
sorun değil (sonuçlar yine çıkar). Gerekirse sonra başlık-normalize ile birleştirilir.

## İsimlendirme — KRİTİK

Projede **"grup" zaten çalışma ekipleri için dolu** (`gruplar`, `grup_uyelikleri`,
`grubum`, `grupUtils.js`). Google Group arşivi için **"forum"** kullanılır:
`forum_konulari`, `forum_mesajlari`, `/api/forum`, `forumArsivi.js`, `forumImap.js`.

## Proje konvansiyonlarına uyum

- **CommonJS** (`require/module.exports`) — proje genelinde. ESM kullanılmaz.
- Route'lar `const { db } = require('../db/database')` ile DB alır (factory yok).
  Servisler `db`'yi parametre alır (script'ten de çağrılır).
- Şema `database.js` `init()` içinden `forumArsiviKur(db)` ile kurulur.
- Zamanlama: **node-cron yok** — mevcut `gunlukYedekZamanla` deseni (recursive
  `setTimeout`), index.js'te `FORUM_SENKRON_SAAT` env ile gate edilir.
- Arama route'u `authMiddleware` ile korunur (iç ekip aracı).
- Playwright root `@playwright/test`'ten gelir (`const { chromium } = require('@playwright/test')`).
- Yeni bağımlılık: `imapflow`, `mailparser` (server'a). node-cron eklenmez.

## Dosya haritası

```
server/db/forumArsivi.js        # şema + FTS5 + konuUpsert/mesajUpsert/mesajAra/konularListe/konuMesajlari
server/db/database.js           # init() içine forumArsiviKur(db) çağrısı (edit)
server/services/forumImap.js    # forumImapSenkron(db,cfg) + forumSenkronZamanla(saat)
server/scripts/forum-backlog.js # CLI: node scripts/forum-backlog.js login | cek [maxKonu]
server/routes/forum.js          # GET /ara, GET /konular, GET /konular/:id (hepsi authMiddleware)
server/app.js                   # app.use('/api/forum', require('./routes/forum')) (edit)
server/index.js                 # forumSenkronZamanla gate (edit)
server/.env.example             # FORUM_GMAIL, FORUM_GMAIL_APP_SIFRE, FORUM_LIST_ID, FORUM_SENKRON_SAAT (edit)
.gitignore                      # .playwright-forum-profil/ (edit)
server/package.json             # imapflow, mailparser (edit)
```

## Şema

```sql
forum_konulari(id, konu_anahtari UNIQUE, baslik, ilk_mesaj_tarihi, son_mesaj_tarihi, mesaj_sayisi, kaynak)
forum_mesajlari(id, message_id UNIQUE, konu_id FK, gonderen, gonderen_email, tarih,
                govde, govde_html, in_reply_to, kaynak)
forum_mesajlari_fts USING fts5(baslik, gonderen, govde, tokenize='unicode61 remove_diacritics 2')
forum_meta(anahtar PK, deger)   -- IMAP UID/uidValidity takibi
```

`remove_diacritics 2` → "sirket" araması "şirket"i bulur (Türkçe diakritik).

## API

- `GET /api/forum/ara?q=...&limit&offset` → FTS5 prefix araması, bm25 sıralama,
  `snippet()` ile parça vurgulama.
- `GET /api/forum/konular?limit&offset` → konu listesi (son mesaj tarihine göre).
- `GET /api/forum/konular/:id` → konunun mesajları (tarih sırasıyla).

## Güvenlik (ZORUNLU)

- `.playwright-forum-profil/` Google oturum çerezlerini tutar → **asla commit edilmez**
  (`.gitignore`). Prod'da dosya izinleri kısıtlı olmalı.
- `.env` / `server/.env` (zaten gitignore'da) ve `FORUM_GMAIL_APP_SIFRE` repoya girmez.
- App şifresi **hiçbir log'a yazılmaz**. Senkron sadece `{taranan, eklenen}` sayısı loglar.
- Gmail "uygulama şifresi" kullanılır (iki adımlı doğrulama açıkken üretilir); normal
  parola IMAP'te çalışmaz.

## Test/doğrulama planı

1. `forumArsiviKur` + upsert/ara için unit test (geçici DB, sahte mesaj).
2. Backlog'u bir kez çek (selektörleri canlı Groups sayfasında oturt).
3. `curl /api/forum/ara?q=...` ile gerçek veride arama kalitesini doğrula
   (prefix, snippet, threading).
4. Doğrulandıktan **sonra** frontend `Forum.js` + menü eklenir.

## Kapsam dışı (YAGNI)

- Frontend arama sayfası (sonraki faz).
- Backlog/IMAP konu birleştirme (gerekirse sonra).
- Mesaj düzenleme/silme UI'ı (arşiv salt-okunur).
