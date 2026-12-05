const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');
const { babaAdminSenkronize } = require('../utils/ustAdmin');
const { SISTEMLER, sistemYetkileriString } = require('../utils/sistemler');
const fs = require('fs');

// Hem DB_PATH (testler + backup.js) hem DATABASE_PATH (origin) desteklenir.
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.join(__dirname, '..', 'ed_sistem.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function init() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roller (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isim TEXT NOT NULL UNIQUE,
      harita_dosya TEXT,
      renk TEXT DEFAULT '#185FA5',
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS kullanicilar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isim TEXT NOT NULL,
      kullanici_adi TEXT NOT NULL UNIQUE,
      sifre_hash TEXT NOT NULL,
      rol_id INTEGER REFERENCES roller(id),
      admin INTEGER DEFAULT 0,
      ana_admin INTEGER DEFAULT 0,
      baba_admin INTEGER DEFAULT 0,
      misafir INTEGER DEFAULT 0,
      misafir_yetkiler TEXT DEFAULT '[]',
      profil_foto TEXT,
      hakkinda TEXT,
      isim_renk TEXT DEFAULT '#10B981',
      isim_efekt TEXT DEFAULT 'duz',
      isim_gizli INTEGER DEFAULT 0,
      aktif INTEGER DEFAULT 1,
      ilk_giris INTEGER DEFAULT 1,
      eposta TEXT,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS basvurular (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isim TEXT NOT NULL,
      eposta TEXT NOT NULL,
      neden TEXT,
      durum TEXT DEFAULT 'bekliyor',
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gorevler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      baslik TEXT NOT NULL,
      aciklama TEXT,
      atanan_id INTEGER REFERENCES kullanicilar(id),
      atayan_id INTEGER REFERENCES kullanicilar(id),
      son_tarih DATE,
      durum TEXT DEFAULT 'bekliyor',
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS konu_ilerlemesi (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      konu_id TEXT NOT NULL,
      harita_dosya TEXT NOT NULL,
      durum TEXT DEFAULT 'bekliyor',
      tamamlanma_tarihi DATETIME,
      UNIQUE(kullanici_id, konu_id)
    );

    CREATE TABLE IF NOT EXISTS kullanici_haritalari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
      harita_dosya TEXT NOT NULL,
      baslik TEXT,
      sira INTEGER DEFAULT 0,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(kullanici_id, harita_dosya)
    );

    CREATE TABLE IF NOT EXISTS aktiviteler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER REFERENCES kullanicilar(id),
      tip TEXT NOT NULL,
      mesaj TEXT NOT NULL,
      kaynak_turu TEXT,
      kaynak_id INTEGER,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS bildirimler (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      mesaj TEXT NOT NULL,
      okundu INTEGER DEFAULT 0,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pano_notlari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      icerik TEXT NOT NULL,
      renk TEXT DEFAULT '#FEF3C7',
      sabit INTEGER DEFAULT 0,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pano_okunma (
      kullanici_id INTEGER PRIMARY KEY REFERENCES kullanicilar(id),
      son_okuma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pano_reaksiyonlari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      not_id INTEGER NOT NULL REFERENCES pano_notlari(id) ON DELETE CASCADE,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
      reaksiyon TEXT NOT NULL,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(not_id, kullanici_id, reaksiyon)
    );

    CREATE TABLE IF NOT EXISTS yardim_talepleri (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isteyen_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      yardimci_id INTEGER REFERENCES kullanicilar(id),
      konu_id TEXT,
      konu_baslik TEXT NOT NULL,
      faz_baslik TEXT,
      aciklama TEXT,
      durum TEXT DEFAULT 'acik',
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
      kapanma_tarihi DATETIME
    );

    CREATE TABLE IF NOT EXISTS kaynaklar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ekleyen_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      baslik TEXT NOT NULL,
      url TEXT NOT NULL,
      kategori TEXT DEFAULT 'Genel',
      aciklama TEXT,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS kaynak_dosyalari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kaynak_id INTEGER NOT NULL REFERENCES kaynaklar(id) ON DELETE CASCADE,
      dosya_adi TEXT NOT NULL,
      url TEXT NOT NULL,
      boyut INTEGER DEFAULT 0,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS duyurular (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER REFERENCES kullanicilar(id),
      icerik TEXT NOT NULL,
      aktif INTEGER DEFAULT 1,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
      kaldirma_tarihi DATETIME
    );

    CREATE TABLE IF NOT EXISTS yorumlar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
      kaynak_turu TEXT NOT NULL,
      kaynak_id INTEGER NOT NULL,
      icerik TEXT NOT NULL,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS gruplar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isim TEXT NOT NULL,
      aciklama TEXT,
      renk TEXT DEFAULT '#185FA5',
      aktif INTEGER DEFAULT 1,
      olusturan_id INTEGER REFERENCES kullanicilar(id),
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS grup_uyelikleri (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grup_id INTEGER NOT NULL REFERENCES gruplar(id) ON DELETE CASCADE,
      kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
      grup_rolu TEXT DEFAULT 'uye',
      birincil INTEGER DEFAULT 0,
      olusturma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(grup_id, kullanici_id)
    );
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_grup_uyelikleri_kullanici ON grup_uyelikleri(kullanici_id)`);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_yorumlar_kaynak ON yorumlar(kaynak_turu, kaynak_id)`);

  // Forum arşivi (Google Group konuşmaları) — ayrı modül, kendi şemasını kurar.
  // "forum_*" bilinçli: "grup_*" projede çalışma ekipleri için kullanılıyor.
  require('./forumArsivi').forumArsiviKur(db);

  const aktiviteKolonlari = db.prepare("PRAGMA table_info(aktiviteler)").all().map((kolon) => kolon.name);
  if (!aktiviteKolonlari.includes('kaynak_turu')) {
    db.prepare("ALTER TABLE aktiviteler ADD COLUMN kaynak_turu TEXT").run();
  }
  if (!aktiviteKolonlari.includes('kaynak_id')) {
    db.prepare("ALTER TABLE aktiviteler ADD COLUMN kaynak_id INTEGER").run();
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_aktiviteler_kaynak ON aktiviteler(kaynak_turu, kaynak_id)`);

  const kullaniciKolonlari = db.prepare("PRAGMA table_info(kullanicilar)").all().map((kolon) => kolon.name);
  if (!kullaniciKolonlari.includes('isim_renk')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN isim_renk TEXT DEFAULT '#10B981'").run();
  }
  if (!kullaniciKolonlari.includes('isim_efekt')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN isim_efekt TEXT DEFAULT 'duz'").run();
  }
  if (!kullaniciKolonlari.includes('ana_admin')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN ana_admin INTEGER DEFAULT 0").run();
  }
  if (!kullaniciKolonlari.includes('baba_admin')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN baba_admin INTEGER DEFAULT 0").run();
  }
  if (!kullaniciKolonlari.includes('misafir')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN misafir INTEGER DEFAULT 0").run();
  }
  if (!kullaniciKolonlari.includes('misafir_yetkiler')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN misafir_yetkiler TEXT DEFAULT '[]'").run();
  }
  if (!kullaniciKolonlari.includes('eposta')) {
    db.prepare('ALTER TABLE kullanicilar ADD COLUMN eposta TEXT').run();
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_kullanicilar_eposta ON kullanicilar(eposta) WHERE eposta IS NOT NULL`);
  if (!kullaniciKolonlari.includes('github_url')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN github_url TEXT").run();
  }
  if (!kullaniciKolonlari.includes('linkedin_url')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN linkedin_url TEXT").run();
  }
  if (!kullaniciKolonlari.includes('son_giris')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN son_giris DATETIME").run();
  }
  if (!kullaniciKolonlari.includes('sistem_yetkileri')) {
    db.prepare("ALTER TABLE kullanicilar ADD COLUMN sistem_yetkileri TEXT DEFAULT '[\"teknofest\"]'").run();
  }
  db.prepare("UPDATE kullanicilar SET sistem_yetkileri = ? WHERE sistem_yetkileri IS NULL OR sistem_yetkileri = ''").run(
    sistemYetkileriString([SISTEMLER.TEKNOFEST])
  );

  function sistemKolonuEkle(tablo) {
    const kolonlar = db.prepare(`PRAGMA table_info(${tablo})`).all().map((k) => k.name);
    if (!kolonlar.includes('sistem')) {
      db.prepare(`ALTER TABLE ${tablo} ADD COLUMN sistem TEXT DEFAULT '${SISTEMLER.TEKNOFEST}'`).run();
    }
    db.prepare(`UPDATE ${tablo} SET sistem = ? WHERE sistem IS NULL OR sistem = ''`).run(SISTEMLER.TEKNOFEST);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_${tablo}_sistem ON ${tablo}(sistem)`);
  }

  [
    'roller',
    'gorevler',
    'aktiviteler',
    'bildirimler',
    'pano_notlari',
    'pano_okunma',
    'yardim_talepleri',
    'kaynaklar',
    'duyurular',
    'gruplar',
  ].forEach(sistemKolonuEkle);

  const panoOkunmaInfo = db.prepare("PRAGMA table_info(pano_okunma)").all();
  const panoOkunmaPk = panoOkunmaInfo.filter((k) => k.pk).map((k) => k.name).join(',');
  if (panoOkunmaPk === 'kullanici_id') {
    db.exec(`
      CREATE TABLE IF NOT EXISTS pano_okunma_yeni (
        kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
        sistem TEXT DEFAULT '${SISTEMLER.TEKNOFEST}',
        son_okuma_tarihi DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (kullanici_id, sistem)
      );
      INSERT OR IGNORE INTO pano_okunma_yeni (kullanici_id, sistem, son_okuma_tarihi)
      SELECT kullanici_id, COALESCE(sistem, '${SISTEMLER.TEKNOFEST}'), son_okuma_tarihi FROM pano_okunma;
      DROP TABLE pano_okunma;
      ALTER TABLE pano_okunma_yeni RENAME TO pano_okunma;
    `);
  }

  const gorevKolonlari = db.prepare("PRAGMA table_info(gorevler)").all().map((k) => k.name);
  if (!gorevKolonlari.includes('grup_id')) {
    db.prepare("ALTER TABLE gorevler ADD COLUMN grup_id INTEGER REFERENCES gruplar(id)").run();
  }
  if (!gorevKolonlari.includes('tamamlanma_tarihi')) {
    db.prepare("ALTER TABLE gorevler ADD COLUMN tamamlanma_tarihi DATETIME").run();
  }

  const duyuruKolonlari = db.prepare("PRAGMA table_info(duyurular)").all().map((k) => k.name);
  if (!duyuruKolonlari.includes('grup_id')) {
    db.prepare("ALTER TABLE duyurular ADD COLUMN grup_id INTEGER REFERENCES gruplar(id)").run();
  }

  db.exec(`CREATE INDEX IF NOT EXISTS idx_gorevler_grup ON gorevler(grup_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_duyurular_grup ON duyurular(grup_id)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_kullanici_haritalari_kullanici ON kullanici_haritalari(kullanici_id)`);

  const ilerlemeInfo = db.prepare('PRAGMA table_info(konu_ilerlemesi)').all();
  const ilerlemeIndexes = db.prepare('PRAGMA index_list(konu_ilerlemesi)').all();
  const eskiTekilIndexVar = ilerlemeIndexes.some((idx) => {
    const kolonlar = db.prepare(`PRAGMA index_info(${idx.name})`).all().map((k) => k.name);
    return idx.unique && kolonlar.join(',') === 'kullanici_id,konu_id';
  });

  if (eskiTekilIndexVar || !ilerlemeInfo.some((k) => k.name === 'harita_dosya')) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS konu_ilerlemesi_yeni (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kullanici_id INTEGER NOT NULL REFERENCES kullanicilar(id),
        konu_id TEXT NOT NULL,
        harita_dosya TEXT NOT NULL,
        durum TEXT DEFAULT 'bekliyor',
        tamamlanma_tarihi DATETIME,
        UNIQUE(kullanici_id, konu_id, harita_dosya)
      );
      INSERT OR IGNORE INTO konu_ilerlemesi_yeni (id, kullanici_id, konu_id, harita_dosya, durum, tamamlanma_tarihi)
      SELECT id, kullanici_id, konu_id, COALESCE(harita_dosya, ''), durum, tamamlanma_tarihi
      FROM konu_ilerlemesi
      WHERE COALESCE(harita_dosya, '') != '';
      DROP TABLE konu_ilerlemesi;
      ALTER TABLE konu_ilerlemesi_yeni RENAME TO konu_ilerlemesi;
    `);
  }

  db.prepare(`
    INSERT OR IGNORE INTO kullanici_haritalari (kullanici_id, harita_dosya, baslik, sira)
    SELECT k.id, r.harita_dosya, r.isim, 0
    FROM kullanicilar k
    JOIN roller r ON k.rol_id = r.id
    WHERE r.harita_dosya IS NOT NULL AND r.harita_dosya != ''
  `).run();

  const smuRol = db.prepare('SELECT id FROM roller WHERE isim = ? AND sistem = ?').get('SMU Harita', SISTEMLER.TEKNOFEST);
  if (!smuRol) {
    db.prepare('INSERT INTO roller (isim, harita_dosya, renk, sistem) VALUES (?, ?, ?, ?)').run(
      'SMU Harita', 'smu_harita.json', '#7C3AED', SISTEMLER.TEKNOFEST
    );
  }

  const basvuruKolonlari = db.prepare('PRAGMA table_info(basvurular)').all().map((k) => k.name);
  if (!basvuruKolonlari.includes('kvkk_onay')) {
    db.prepare('ALTER TABLE basvurular ADD COLUMN kvkk_onay INTEGER DEFAULT 0').run();
  }
  if (!basvuruKolonlari.includes('kvkk_onay_tarihi')) {
    db.prepare('ALTER TABLE basvurular ADD COLUMN kvkk_onay_tarihi DATETIME').run();
  }

  const adminVar = db.prepare('SELECT id FROM kullanicilar WHERE admin = 1').get();
  if (!adminVar) {
    const seedPass = process.env.SEED_ADMIN_PASSWORD;
    if (!seedPass) {
      throw new Error('SEED_ADMIN_PASSWORD tanımlı değil — varsayılan admin seed edilemez. server/.env dosyasına ekleyin.');
    }
    const hash = bcrypt.hashSync(seedPass, 10);
    const ilkGiris = process.env.E2E_MODE === '1' ? 0 : 1;
    db.prepare(`
      INSERT INTO kullanicilar (isim, kullanici_adi, sifre_hash, admin, aktif, ilk_giris)
      VALUES (?, ?, ?, 1, 1, ?)
    `).run('Admin', 'admin', hash, ilkGiris);
  }

  if (process.env.E2E_MODE === '1') {
    const e2ePass = process.env.SEED_ADMIN_PASSWORD;
    if (e2ePass) {
      const e2eHash = bcrypt.hashSync(e2ePass, 10);
      db.prepare(`
        UPDATE kullanicilar SET sifre_hash = ?, ilk_giris = 0 WHERE kullanici_adi = 'admin' AND admin = 1
      `).run(e2eHash);
    }
  }

  // 1) Baba admin — kullanıcı adı (kurucu/Kurucu) veya BABA_ADMIN_EPOSTA ile eşleşen aktif hesaplar
  const babaAdminIdler = babaAdminSenkronize(db);

  // 2) Ana admin — baba admin hesapları dışında başka bir admin'e (devredilebilir)
  const anaAdminSayisi = db.prepare('SELECT COUNT(*) as sayi FROM kullanicilar WHERE ana_admin = 1 AND aktif = 1').get();
  if (anaAdminSayisi.sayi === 0) {
    const ilkAdmin = babaAdminIdler.length > 0
      ? db.prepare(`
          SELECT id FROM kullanicilar
          WHERE admin = 1 AND aktif = 1 AND id NOT IN (${babaAdminIdler.map(() => '?').join(', ')})
          ORDER BY id ASC LIMIT 1
        `).get(...babaAdminIdler)
      : db.prepare(`
          SELECT id FROM kullanicilar
          WHERE admin = 1 AND aktif = 1 AND COALESCE(baba_admin, 0) = 0
          ORDER BY id ASC LIMIT 1
        `).get();
    if (ilkAdmin) db.prepare('UPDATE kullanicilar SET ana_admin = 1, admin = 1 WHERE id = ?').run(ilkAdmin.id);
  } else if (anaAdminSayisi.sayi > 1) {
    const ilkAnaAdmin = db.prepare('SELECT id FROM kullanicilar WHERE ana_admin = 1 AND aktif = 1 ORDER BY id ASC LIMIT 1').get();
    db.prepare('UPDATE kullanicilar SET ana_admin = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE ana_admin = 1').run(ilkAnaAdmin.id);
  }

  db.prepare('UPDATE kullanicilar SET ana_admin = 0 WHERE baba_admin = 1 AND ana_admin = 1').run();

  // Başlangıç rolleri yoksa oluştur
  const rolSayisi = db.prepare('SELECT COUNT(*) as sayi FROM roller').get();
  if (rolSayisi.sayi === 0) {
    const dataDir = path.join(__dirname, '..', '..', 'data');
    const baslangicRoller = [
      { isim: 'SDR/RF', harita_dosya: 'sdr_rf.json', renk: '#185FA5' },
      { isim: 'Embedded/HW', harita_dosya: 'embedded_hw.json', renk: '#0F6E56' },
      { isim: 'AI/UI/Backend', harita_dosya: 'ai_ui_backend.json', renk: '#854F0B' },
    ];
    const ekle = db.prepare('INSERT INTO roller (isim, harita_dosya, renk) VALUES (?, ?, ?)');
    for (const r of baslangicRoller) {
      ekle.run(r.isim, r.harita_dosya, r.renk);
    }
  }

  // Varsayılan çalışma grubu + mevcut üyeleri ata
  let genelGrup = db.prepare("SELECT id FROM gruplar WHERE isim = 'Genel Ekip' AND aktif = 1").get();
  if (!genelGrup) {
    const ilkAdmin = db.prepare('SELECT id FROM kullanicilar WHERE admin = 1 ORDER BY id ASC LIMIT 1').get();
    const sonuc = db.prepare(`
      INSERT INTO gruplar (isim, aciklama, renk, olusturan_id)
      VALUES ('Genel Ekip', 'Tüm ekip üyelerinin varsayılan ekibi', '#185FA5', ?)
    `).run(ilkAdmin?.id || null);
    genelGrup = { id: sonuc.lastInsertRowid };
  }

  const grupsuzUyeler = db.prepare(`
    SELECT k.id
    FROM kullanicilar k
    WHERE k.aktif = 1
      AND NOT EXISTS (SELECT 1 FROM grup_uyelikleri gu WHERE gu.kullanici_id = k.id)
  `).all();

  const grubaEkle = db.prepare(`
    INSERT INTO grup_uyelikleri (grup_id, kullanici_id, grup_rolu, birincil)
    VALUES (?, ?, 'uye', 1)
  `);
  for (const uye of grupsuzUyeler) {
    grubaEkle.run(genelGrup.id, uye.id);
  }
}

module.exports = { db, init };
