const { createApp } = require('./app');
const { db, init } = require('./db/database');
const { yedekAl, gunlukYedekZamanla } = require('./db/backup');
const { forumSenkronZamanla } = require('./services/forumImap');

const app = createApp();

init();

if (process.env.BACKUP_ON_START === '1') {
  try {
    const sonuc = yedekAl();
    if (sonuc.ok) console.log(`[backup] Başlangıç yedeği: ${sonuc.dosya}`);
  } catch (err) {
    console.warn('[backup] Başlangıç yedeği alınamadı:', err.message);
  }
}

const backupHours = parseInt(process.env.BACKUP_INTERVAL_HOURS || '0', 10);
if (backupHours > 0) {
  gunlukYedekZamanla(backupHours);
  console.log(`[backup] Otomatik yedekleme: her ${backupHours} saatte bir`);
}

// Forum arşivi IMAP senkronu (opsiyonel) — FORUM_SENKRON_SAAT tanımlıysa başlat.
const forumSaat = parseInt(process.env.FORUM_SENKRON_SAAT || '0', 10);
if (forumSaat > 0) {
  if (!process.env.FORUM_GMAIL || !process.env.FORUM_GMAIL_APP_SIFRE) {
    console.warn('[forum] FORUM_SENKRON_SAAT tanımlı ama FORUM_GMAIL/FORUM_GMAIL_APP_SIFRE eksik — senkron başlatılmadı');
  } else {
    forumSenkronZamanla(
      db,
      {
        user: process.env.FORUM_GMAIL,
        pass: process.env.FORUM_GMAIL_APP_SIFRE,
        listId: process.env.FORUM_LIST_ID || '2026-elektronk-harp-yarimasi.googlegroups.com',
      },
      forumSaat,
    );
    console.log(`[forum] IMAP senkron: her ${forumSaat} saatte bir`);
  }
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`ED Sistem sunucu çalışıyor: http://localhost:${PORT}`);
});
