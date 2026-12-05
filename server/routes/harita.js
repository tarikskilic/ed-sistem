const express = require('express');
const path = require('path');
const fs = require('fs');
const { db } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');
const { grupErisimKontrol } = require('../utils/grupUtils');

const router = express.Router();

const DATA_DIR = path.resolve(__dirname, '..', '..', 'data');

function guvenliVeriYolu(dosyaAdi) {
  if (!dosyaAdi || typeof dosyaAdi !== 'string') return null;
  const tam = path.resolve(DATA_DIR, dosyaAdi);
  if (tam !== DATA_DIR && !tam.startsWith(DATA_DIR + path.sep)) return null;
  return tam;
}

function haritaOku(haritaDosya) {
  const dosyaYolu = guvenliVeriYolu(haritaDosya);
  if (!dosyaYolu || !fs.existsSync(dosyaYolu)) return null;
  return JSON.parse(fs.readFileSync(dosyaYolu, 'utf-8'));
}

function konuDetayiBul(haritaDosya, konuId) {
  try {
    const harita = haritaOku(haritaDosya);
    if (!harita) return null;
    for (const faz of harita.fazlar || []) {
      const konu = (faz.konular || []).find((k) => k.id === konuId);
      if (konu) {
        return {
          fazBaslik: faz.baslik,
          fazNumara: faz.numara,
          konuBaslik: konu.baslik,
          konuNumara: konu.numara,
        };
      }
    }
  } catch {}
  return null;
}

function kullaniciHaritalari(kullaniciId) {
  const haritalar = db.prepare(`
    SELECT kh.harita_dosya, COALESCE(kh.baslik, r.isim, kh.harita_dosya) as baslik, kh.sira
    FROM kullanici_haritalari kh
    LEFT JOIN roller r ON r.harita_dosya = kh.harita_dosya
    WHERE kh.kullanici_id = ?
    ORDER BY kh.sira ASC, kh.id ASC
  `).all(kullaniciId);

  if (haritalar.length > 0) return haritalar;

  return db.prepare(`
    SELECT r.harita_dosya, r.isim as baslik, 0 as sira
    FROM kullanicilar k
    JOIN roller r ON k.rol_id = r.id
    WHERE k.id = ? AND r.harita_dosya IS NOT NULL AND r.harita_dosya != ''
  `).all(kullaniciId);
}

function haritalariBirlestir(kullaniciId) {
  const haritalar = kullaniciHaritalari(kullaniciId);
  if (haritalar.length === 0) return null;

  const ilerlemeler = db.prepare(`
    SELECT konu_id, harita_dosya, durum, tamamlanma_tarihi
    FROM konu_ilerlemesi
    WHERE kullanici_id = ?
  `).all(kullaniciId);
  const ilerlemeHarita = new Map(
    ilerlemeler.map((il) => [`${il.harita_dosya}::${il.konu_id}`, il])
  );

  const sonuc = { rol: '', toplam_faz: 0, haritalar: [], fazlar: [] };

  for (const haritaMeta of haritalar) {
    const harita = haritaOku(haritaMeta.harita_dosya);
    if (!harita) continue;

    const kaynakBaslik = harita.rol || harita.baslik || haritaMeta.baslik || haritaMeta.harita_dosya;
    const haritaSira = sonuc.haritalar.length + 1;

    for (const [fazIndex, faz] of (harita.fazlar || []).entries()) {
      const konular = (faz.konular || []).map((konu) => {
        const il = ilerlemeHarita.get(`${haritaMeta.harita_dosya}::${konu.id}`);
        return {
          ...konu,
          harita_dosya: haritaMeta.harita_dosya,
          harita_baslik: kaynakBaslik,
          durum: il?.durum ?? 'bekliyor',
          tamamlanma_tarihi: il?.tamamlanma_tarihi ?? null,
        };
      });

      sonuc.fazlar.push({
        ...faz,
        id: `${haritaMeta.harita_dosya}::${faz.id || faz.numara}`,
        kaynak_harita: haritaMeta.harita_dosya,
        kaynak_baslik: kaynakBaslik,
        harita_sira: haritaSira,
        kaynak_ilk_faz: fazIndex === 0,
        global_numara: sonuc.fazlar.length + 1,
        numara: faz.numara || fazIndex + 1,
        konular,
      });
    }

    sonuc.haritalar.push({
      baslik: kaynakBaslik,
      harita_dosya: haritaMeta.harita_dosya,
      toplam_faz: (harita.fazlar || []).length,
    });
  }

  sonuc.rol = sonuc.haritalar.map((h) => h.baslik).join(' + ');
  sonuc.toplam_faz = sonuc.fazlar.length;
  return sonuc.fazlar.length > 0 ? sonuc : null;
}

function konuHaritasiBul(kullaniciId, konuId, istenenHaritaDosya = null) {
  const haritalar = kullaniciHaritalari(kullaniciId);
  for (const harita of haritalar) {
    if (istenenHaritaDosya && harita.harita_dosya !== istenenHaritaDosya) continue;
    const detay = konuDetayiBul(harita.harita_dosya, konuId);
    if (detay) return { ...detay, harita_dosya: harita.harita_dosya };
  }
  return null;
}

function haritaToplamKonu(haritaDosya) {
  try {
    const harita = haritaOku(haritaDosya);
    if (!harita) return 0;
    return (harita.fazlar || []).reduce((acc, faz) => acc + (faz.konular || []).length, 0);
  } catch {
    return 0;
  }
}

router.get('/', authMiddleware, (req, res) => {
  const harita = haritalariBirlestir(req.kullanici.id);
  if (!harita) return res.status(404).json({ hata: 'Harita atanmamis' });
  res.json(harita);
});

router.get('/:kullanici_id', authMiddleware, (req, res) => {
  const hedefId = parseInt(req.params.kullanici_id);
  if (!req.kullanici.admin && req.kullanici.id !== hedefId) {
    return res.status(403).json({ hata: 'Yetki yok' });
  }

  const harita = haritalariBirlestir(hedefId);
  if (!harita) return res.status(404).json({ hata: 'Harita atanmamis' });
  res.json(harita);
});

router.post('/konu/:konu_id/tamamla', authMiddleware, (req, res) => {
  const { durum } = req.body;
  const gecerliDurumlar = ['bekliyor', 'devam', 'tamamlandi'];
  if (!gecerliDurumlar.includes(durum)) return res.status(400).json({ hata: 'Gecersiz durum' });

  const haritaDosya = req.body.harita_dosya ? String(req.body.harita_dosya) : null;
  const detay = konuHaritasiBul(req.kullanici.id, req.params.konu_id, haritaDosya);
  if (!detay) return res.status(400).json({ hata: 'Konu icin atanmis harita bulunamadi' });

  const tamamlanmaTarihi = durum === 'tamamlandi' ? new Date().toISOString() : null;
  db.prepare(`
    INSERT INTO konu_ilerlemesi (kullanici_id, konu_id, harita_dosya, durum, tamamlanma_tarihi)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kullanici_id, konu_id, harita_dosya) DO UPDATE SET durum = ?, tamamlanma_tarihi = ?
  `).run(
    req.kullanici.id,
    req.params.konu_id,
    detay.harita_dosya,
    durum,
    tamamlanmaTarihi,
    durum,
    tamamlanmaTarihi
  );

  if (durum === 'tamamlandi') {
    const kullanici = db.prepare('SELECT isim FROM kullanicilar WHERE id = ?').get(req.kullanici.id);
    const mesaj = `${kullanici?.isim || 'Uye'} ${detay.konuNumara} ${detay.konuBaslik} konusunu tamamladi (${detay.fazNumara}. Faz: ${detay.fazBaslik})`;
    db.prepare('INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, ?, ?, ?)').run(
      req.kullanici.id,
      'konu_tamamlandi',
      mesaj,
      req.aktifSistem
    );
  }

  res.json({ mesaj: 'Ilerleme guncellendi' });
});

router.get('/ilerleme/ekip', authMiddleware, (req, res) => {
  const grupId = req.query.grup_id ? parseInt(req.query.grup_id, 10) : null;

  if (grupId && !grupErisimKontrol(req.kullanici, grupId, db)) {
    return res.status(403).json({ hata: 'Bu gruba erisim yok' });
  }

  const uyeler = grupId
    ? db.prepare(`
      SELECT k.id, k.isim, k.isim_renk, k.isim_efekt, k.isim_gizli, k.profil_foto,
             r.isim as rol_isim, r.renk as rol_renk
      FROM kullanicilar k
      JOIN grup_uyelikleri gu ON gu.kullanici_id = k.id
      LEFT JOIN roller r ON k.rol_id = r.id
      WHERE k.aktif = 1 AND gu.grup_id = ?
    `).all(grupId)
    : db.prepare(`
      SELECT k.id, k.isim, k.isim_renk, k.isim_efekt, k.isim_gizli, k.profil_foto,
             r.isim as rol_isim, r.renk as rol_renk
      FROM kullanicilar k
      LEFT JOIN roller r ON k.rol_id = r.id
      WHERE k.aktif = 1
    `).all();

  const ortakDosya = path.join(DATA_DIR, 'ortak_egitim.json');
  let ortakToplam = 0;
  try {
    const ortak = JSON.parse(fs.readFileSync(ortakDosya, 'utf-8'));
    ortakToplam = (ortak.konular || []).length;
  } catch {}

  const sonuc = [];

  for (const uye of uyeler) {
    const haritalar = kullaniciHaritalari(uye.id);
    if (haritalar.length === 0) continue;

    let toplamKonu = 0;
    let tamamlananKonu = 0;
    const haritaDosyalari = haritalar.map((h) => h.harita_dosya);

    for (const harita of haritalar) {
      toplamKonu += haritaToplamKonu(harita.harita_dosya);
    }

    if (haritaDosyalari.length > 0) {
      const placeholders = haritaDosyalari.map(() => '?').join(',');
      tamamlananKonu = db.prepare(`
        SELECT COUNT(*) as sayi
        FROM konu_ilerlemesi
        WHERE kullanici_id = ?
          AND durum = 'tamamlandi'
          AND harita_dosya IN (${placeholders})
      `).get(uye.id, ...haritaDosyalari).sayi;
    }

    const ortakIlerlemeler = db.prepare(`
      SELECT konu_id, durum FROM konu_ilerlemesi WHERE kullanici_id = ? AND harita_dosya = 'ortak_egitim.json'
    `).all(uye.id);
    const ortakTamamlanan = ortakIlerlemeler.filter((il) => il.durum === 'tamamlandi').length;

    sonuc.push({
      id: uye.id,
      isim: (!req.kullanici.admin && uye.isim_gizli) ? null : uye.isim,
      isim_renk: uye.isim_renk,
      isim_efekt: uye.isim_efekt,
      isim_gizli: uye.isim_gizli,
      profil_foto: uye.profil_foto,
      rol_isim: uye.rol_isim,
      rol_renk: uye.rol_renk,
      toplam_konu: toplamKonu,
      tamamlanan_konu: tamamlananKonu,
      yuzde: toplamKonu > 0 ? Math.round((tamamlananKonu / toplamKonu) * 100) : 0,
      ortak_tamamlanan: ortakTamamlanan,
      ortak_toplam: ortakToplam,
      ortak_yuzde: ortakToplam > 0 ? Math.round((ortakTamamlanan / ortakToplam) * 100) : 0,
    });
  }

  res.json(sonuc);
});

module.exports = router;
