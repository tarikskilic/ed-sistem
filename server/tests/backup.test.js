const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ed-backup-test-'));
const dbPath = path.join(tmpDir, 'test.db');
const backupDir = path.join(tmpDir, 'backups');

// ÖNEMLİ: backup.js modül yüklenirken DB_PATH/BACKUP_DIR sabitlerini okur;
// bu yüzden require ETMEDEN ÖNCE env değişkenleri ayarlanmalı.
process.env.DB_PATH = dbPath;
process.env.BACKUP_DIR = backupDir;
process.env.UPLOADS_DIR = path.join(tmpDir, 'uploads');
process.env.SEED_ADMIN_PASSWORD = 'test-seed-pass';

const { yedekAl, yedekGeriYukle } = require('../db/backup');

before(() => {
  delete require.cache[require.resolve('../db/database')];
  require('../db/database').init();
});

after(() => {
  try {
    const { db } = require('../db/database');
    if (db && db.open) db.close();
  } catch {}
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('backup', () => {
  it('yedekAl dosya oluşturur', () => {
    const sonuc = yedekAl();
    assert.equal(sonuc.ok, true);
    assert.ok(fs.existsSync(sonuc.dosya));
  });

  it('yedekGeriYukle veritabanını geri yükler (.tar.gz)', () => {
    let { db } = require('../db/database');
    db.prepare("INSERT INTO basvurular (isim, eposta, neden, kvkk_onay) VALUES ('Restore', 'r@test.com', 'x', 1)").run();
    db.pragma('wal_checkpoint(TRUNCATE)');

    const yedek = yedekAl();
    assert.equal(yedek.ok, true);
    assert.ok(yedek.dosya.endsWith('.tar.gz'));

    // DB'yi boz ve bağlantıyı kapat
    db.close();
    fs.writeFileSync(dbPath, Buffer.from('bozuk-veritabani'));

    const geri = yedekGeriYukle(yedek.dosya);
    assert.equal(geri.ok, true);
    assert.ok(geri.on_yedek, 'restore öncesi yedek alınmalı');

    // Geri yüklenen DB geçerli olmalı ve eklenen satırı içermeli
    const Database = require('better-sqlite3');
    const restoredDb = new Database(dbPath, { readonly: true });
    const satir = restoredDb
      .prepare("SELECT COUNT(*) AS sayi FROM basvurular WHERE isim = 'Restore'")
      .get();
    restoredDb.close();
    assert.equal(satir.sayi, 1);
  });

  it('yedekGeriYukle olmayan dosya için hata döner', () => {
    const geri = yedekGeriYukle(path.join(tmpDir, 'yok.tar.gz'));
    assert.equal(geri.ok, false);
  });
});
