const express = require('express');
const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { db } = require('../db/database');
const { yedekAl, yedekListesi, BACKUP_DIR } = require('../db/backup');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { ustAdminMi } = require('../utils/ustAdmin');
const requestLogger = require('../middleware/requestLogger');

const router = express.Router();
const repoPath = path.join(__dirname, '..', '..');
const baslamaZamani = new Date();

function komut(calistirilacak, args) {
  return new Promise((resolve, reject) => {
    execFile(calistirilacak, args, { cwd: repoPath, timeout: 5000 }, (error, stdout, stderr) => {
      if (error) {
        error.detay = stderr;
        reject(error);
        return;
      }
      resolve(stdout.trim());
    });
  });
}

function git(args) {
  return komut('git', args);
}

function anaAdminMiddleware(req, res, next) {
  // ana_admin VEYA baba_admin (en üst yetki) erişebilir.
  if (!ustAdminMi(req.kullanici)) {
    return res.status(403).json({ hata: 'Bu alana sadece ana admin erisebilir' });
  }
  next();
}

function yedekOzet(yedek) {
  return {
    ad: yedek.ad,
    boyut: yedek.boyut,
    tarih: yedek.mtime,
    tur: yedek.tur,
  };
}

async function diskDurumu() {
  try {
    if (process.platform === 'win32') {
      const kok = path.parse(repoPath).root.replace('\\', '');
      const cikti = await komut('wmic', ['logicaldisk', 'where', `DeviceID='${kok}'`, 'get', 'FreeSpace,Size', '/value']);
      const bos = Number(cikti.match(/FreeSpace=(\d+)/)?.[1]);
      const toplam = Number(cikti.match(/Size=(\d+)/)?.[1]);
      if (Number.isFinite(bos) && Number.isFinite(toplam) && toplam > 0) {
        return { toplam, bos, kullanilan: toplam - bos, yuzde: Math.round(((toplam - bos) / toplam) * 100) };
      }
    } else {
      const cikti = await komut('df', ['-k', repoPath]);
      const parcalar = cikti.split('\n')[1]?.trim().split(/\s+/);
      if (parcalar?.length >= 5) {
        const toplam = Number(parcalar[1]) * 1024;
        const kullanilan = Number(parcalar[2]) * 1024;
        const bos = Number(parcalar[3]) * 1024;
        return { toplam, bos, kullanilan, yuzde: Math.round((kullanilan / toplam) * 100) };
      }
    }
  } catch {}
  return null;
}

// GET /api/admin/basvurular
router.get('/basvurular', authMiddleware, adminMiddleware, (req, res) => {
  const basvurular = db.prepare("SELECT * FROM basvurular WHERE durum = 'bekliyor' ORDER BY olusturma_tarihi DESC").all();
  res.json(basvurular);
});

// PUT /api/admin/basvurular/:id/reddet
router.put('/basvurular/:id/reddet', authMiddleware, adminMiddleware, (req, res) => {
  db.prepare("UPDATE basvurular SET durum = 'reddedildi' WHERE id = ?").run(req.params.id);
  res.json({ mesaj: 'Başvuru reddedildi' });
});

// GET /api/admin/istatistik
router.get('/istatistik', authMiddleware, adminMiddleware, (req, res) => {
  const toplamUye = db.prepare('SELECT COUNT(*) as sayi FROM kullanicilar WHERE aktif = 1 AND admin = 0').get();
  const bekleyenBasvuru = db.prepare("SELECT COUNT(*) as sayi FROM basvurular WHERE durum = 'bekliyor'").get();
  const aktifGorev = db.prepare("SELECT COUNT(*) as sayi FROM gorevler WHERE durum != 'tamamlandi' AND sistem = ?").get(req.aktifSistem);
  res.json({
    toplam_uye: toplamUye.sayi,
    bekleyen_basvuru: bekleyenBasvuru.sayi,
    aktif_gorev: aktifGorev.sayi,
  });
});

// GET /api/admin/sistem-durumu
router.get('/sistem-durumu', authMiddleware, adminMiddleware, async (req, res) => {
  let gitBilgisi = null;
  try {
    const [branch, hash, kisaHash, yazar, tarih, mesaj] = await Promise.all([
      git(['rev-parse', '--abbrev-ref', 'HEAD']),
      git(['rev-parse', 'HEAD']),
      git(['rev-parse', '--short', 'HEAD']),
      git(['log', '-1', '--pretty=format:%an']),
      git(['log', '-1', '--date=iso-strict', '--pretty=format:%ad']),
      git(['log', '-1', '--pretty=format:%s']),
    ]);
    gitBilgisi = { branch, hash, kisaHash, yazar, tarih, mesaj };
  } catch {}

  const toplamBellek = os.totalmem();
  const bosBellek = os.freemem();

  res.json({
    backend: {
      durum: 'calisiyor',
      baslama_zamani: baslamaZamani.toISOString(),
      calisma_suresi_saniye: Math.floor(process.uptime()),
      node: process.version,
      platform: `${os.type()} ${os.release()}`,
      bellek: {
        toplam: toplamBellek,
        bos: bosBellek,
        kullanilan: toplamBellek - bosBellek,
      },
    },
    git: gitBilgisi,
    disk: await diskDurumu(),
  });
});

// GET /api/admin/yedekler — Ana admin icin yerel veritabani yedekleri
router.get('/yedekler', authMiddleware, adminMiddleware, anaAdminMiddleware, (req, res) => {
  const liste = yedekListesi().slice(0, 5).map(yedekOzet);
  res.json({
    son_yedek: liste[0] || null,
    yedekler: liste,
    google_drive: {
      durum: 'hazirlaniyor',
      mesaj: 'Google Drive yedekleme baglantisi hazirlaniyor. Simdilik tam yedekler sunucuda tutuluyor.',
    },
  });
});

// POST /api/admin/yedekler — Manuel yerel veritabani yedegi al
router.post('/yedekler', authMiddleware, adminMiddleware, anaAdminMiddleware, (req, res) => {
  const sonuc = yedekAl();
  if (!sonuc.ok) return res.status(500).json({ hata: sonuc.hata || 'Yedek alinamadi' });

  const liste = yedekListesi().slice(0, 5).map(yedekOzet);
  res.json({
    mesaj: 'Yedek alindi',
    son_yedek: liste[0] || null,
    yedekler: liste,
  });
});

// GET /api/admin/yedekler/:ad/indir — Secili DB yedegini indir
router.get('/yedekler/:ad/indir', authMiddleware, adminMiddleware, anaAdminMiddleware, (req, res) => {
  const ad = path.basename(req.params.ad);
  if (!ad.startsWith('ed_sistem_') || !(ad.endsWith('.db') || ad.endsWith('.tar.gz'))) {
    return res.status(400).json({ hata: 'Gecersiz yedek dosyasi' });
  }

  const dosya = path.join(BACKUP_DIR, ad);
  if (!fs.existsSync(dosya)) {
    return res.status(404).json({ hata: 'Yedek dosyasi bulunamadi' });
  }

  res.download(dosya, ad);
});

function kullanimMetrikleri(aktifSistem = 'teknofest') {
  const toplamUye = db.prepare(`
    SELECT COUNT(*) as sayi FROM kullanicilar WHERE aktif = 1 AND admin = 0
  `).get().sayi;

  const haftalikAktif = db.prepare(`
    SELECT COUNT(DISTINCT kullanici_id) as sayi FROM aktiviteler
    WHERE kullanici_id IS NOT NULL
      AND sistem = ?
      AND olusturma_tarihi >= datetime('now', '-7 days')
  `).get(aktifSistem).sayi;

  const bekleyenBasvuru = db.prepare(`
    SELECT COUNT(*) as sayi FROM basvurular WHERE durum = 'bekliyor'
  `).get().sayi;

  const aktifGorev = db.prepare(`
    SELECT COUNT(*) as sayi FROM gorevler WHERE durum != 'tamamlandi' AND sistem = ?
  `).get(aktifSistem).sayi;

  return {
    toplam_uye: toplamUye,
    haftalik_aktif_uye: haftalikAktif,
    haftalik_aktif_oran: toplamUye > 0 ? Math.round((haftalikAktif / toplamUye) * 100) : 0,
    bekleyen_basvuru: bekleyenBasvuru,
    aktif_gorev: aktifGorev,
  };
}

// GET /api/admin/metrics — İstek metrikleri (OPS-3)
router.get('/metrics', authMiddleware, adminMiddleware, (req, res) => {
  res.json({
    ...requestLogger.getMetrics(),
    kullanim: kullanimMetrikleri(req.aktifSistem),
  });
});

// GET /api/admin/gizlilik — Toplu gizlilik özeti
router.get('/gizlilik', authMiddleware, adminMiddleware, (req, res) => {
  const ozet = db.prepare(`
    SELECT
      SUM(CASE WHEN isim_gizli = 1 THEN 1 ELSE 0 END) as gizli,
      SUM(CASE WHEN isim_gizli = 0 OR isim_gizli IS NULL THEN 1 ELSE 0 END) as acik,
      COUNT(*) as toplam
    FROM kullanicilar
    WHERE admin = 0 AND aktif = 1
  `).get();
  res.json(ozet);
});

// PUT /api/admin/gizlilik — Toplu gizlilik değiştir
router.put('/gizlilik', authMiddleware, adminMiddleware, (req, res) => {
  const { isim_gizli } = req.body;
  db.prepare('UPDATE kullanicilar SET isim_gizli = ? WHERE admin = 0').run(isim_gizli ? 1 : 0);
  res.json({ mesaj: 'Gizlilik ayarı güncellendi' });
});

module.exports = router;
