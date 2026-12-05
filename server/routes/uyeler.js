const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { ustAdminMi, anaAdminMi, anaAdminDevredilebilirMi, babaAdminEpostaRezerveMi, babaAdminSenkronize, normalizeEposta } = require('../utils/ustAdmin');
const { gecerliEposta } = require('../utils/validate');
const { SISTEMLER, sistemYetkileriParse, sistemYetkileriString } = require('../utils/sistemler');

const router = express.Router();
const ANA_ADMIN_EFEKTLERI = new Set(['signal', 'radar', 'matrix', 'gold']);
const KORUMALI_HARITALAR = new Set(['smu_harita.json']);
const MISAFIR_SAYFALARI = new Set([
  'panel',
  'harita',
  'ekip-ilerlemesi',
  'ortak-egitim',
  'gorevler',
  'eh-konfigurator',
  'pano',
  'yardim',
  'forum',
  'kaynaklar',
]);

function temizMisafirYetkileri(yetkiler) {
  if (!Array.isArray(yetkiler)) return [];
  const temiz = [...new Set(yetkiler.filter((yetki) => MISAFIR_SAYFALARI.has(yetki)))];
  return temiz;
}

function temizSistemYetkileri(yetkiler) {
  const temiz = sistemYetkileriParse(JSON.stringify(Array.isArray(yetkiler) ? yetkiler : []));
  return temiz.length > 0 ? temiz : [SISTEMLER.TEKNOFEST];
}

function temizHaritaYetkileri(haritalar) {
  if (!Array.isArray(haritalar)) return [];
  return [...new Set(
    haritalar
      .map((harita) => String(harita || '').trim())
      .filter(Boolean)
  )];
}

function rolHaritasi(rolId) {
  return rolId
    ? db.prepare('SELECT harita_dosya FROM roller WHERE id = ?').get(rolId)?.harita_dosya
    : null;
}

function haritaListesiRolIle(haritalar, rolId = null) {
  const temiz = temizHaritaYetkileri(haritalar);
  const rolHarita = rolHaritasi(rolId);
  if (rolHarita && !temiz.includes(rolHarita)) temiz.unshift(rolHarita);
  return temiz;
}

function korumaliHaritaKontrol(req, sonrakiHaritalar, mevcutHaritalar = []) {
  if (ustAdminMi(req.kullanici)) return null;

  const yeniKorumali = sonrakiHaritalar.some((harita) => KORUMALI_HARITALAR.has(harita));
  const onceKorumali = mevcutHaritalar.some((harita) => KORUMALI_HARITALAR.has(harita));
  if (!yeniKorumali || onceKorumali) return null;

  const beklenen = process.env.SMU_HARITA_ATAMA_SIFRESI;
  if (!beklenen) return 'SMU harita atama sifresi sunucuda tanimli degil';
  if (String(req.body.smu_harita_sifre || '') !== beklenen) return 'SMU haritasini atamak icin sifre gerekli';
  return null;
}

function kullaniciHaritalari(kullaniciId) {
  return db.prepare(`
    SELECT kh.harita_dosya, COALESCE(kh.baslik, r.isim, kh.harita_dosya) as baslik
    FROM kullanici_haritalari kh
    LEFT JOIN roller r ON r.harita_dosya = kh.harita_dosya
    WHERE kh.kullanici_id = ?
    ORDER BY kh.sira ASC, kh.id ASC
  `).all(kullaniciId);
}

function kullaniciHaritalariniYaz(kullaniciId, haritalar, rolId = null) {
  const temiz = haritaListesiRolIle(haritalar, rolId);

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM kullanici_haritalari WHERE kullanici_id = ?').run(kullaniciId);
    const ekle = db.prepare(`
      INSERT OR IGNORE INTO kullanici_haritalari (kullanici_id, harita_dosya, baslik, sira)
      VALUES (?, ?, (SELECT isim FROM roller WHERE harita_dosya = ? LIMIT 1), ?)
    `);
    temiz.forEach((harita, index) => ekle.run(kullaniciId, harita, harita, index));
  });
  tx();
}

function uyeCevap(uye, secenekler = {}) {
  let misafirYetkiler = [];
  try {
    misafirYetkiler = JSON.parse(uye.misafir_yetkiler || '[]');
  } catch {
    misafirYetkiler = [];
  }
  const cevap = { ...uye };
  if (!secenekler.sonGirisGoster) delete cevap.son_giris;
  return {
    ...cevap,
    misafir_yetkiler: Array.isArray(misafirYetkiler) ? misafirYetkiler : [],
    sistem_yetkileri: sistemYetkileriParse(uye.sistem_yetkileri),
    haritalar: kullaniciHaritalari(uye.id),
  };
}

// GET /api/uyeler - Admin tumunu, digerleri aktif listesini gorur
router.get('/', authMiddleware, (req, res) => {
  let sorgu;
  if (req.kullanici.admin) {
    sorgu = db.prepare(`
      SELECT k.id, k.isim, k.kullanici_adi, k.eposta, k.rol_id, k.admin, k.ana_admin, k.baba_admin, k.profil_foto,
             k.isim_renk, k.isim_efekt, k.isim_gizli, k.aktif, k.olusturma_tarihi,
             k.misafir, k.misafir_yetkiler, k.sistem_yetkileri,
             k.son_giris,
             r.isim as rol_isim, r.renk as rol_renk
      FROM kullanicilar k
      LEFT JOIN roller r ON k.rol_id = r.id
      ORDER BY k.ana_admin DESC, k.baba_admin DESC, k.olusturma_tarihi DESC
    `);
  } else {
    sorgu = db.prepare(`
      SELECT k.id,
             CASE WHEN k.isim_gizli = 1 THEN NULL ELSE k.isim END as isim,
             k.rol_id, k.profil_foto, k.isim_renk, k.isim_efekt, k.isim_gizli,
             k.sistem_yetkileri,
             r.isim as rol_isim, r.renk as rol_renk
      FROM kullanicilar k
      LEFT JOIN roller r ON k.rol_id = r.id
      WHERE k.aktif = 1
      ORDER BY k.olusturma_tarihi DESC
    `);
  }
  res.json(sorgu.all().map((uye) => uyeCevap(uye, { sonGirisGoster: anaAdminMi(req.kullanici) })));
});

// GET /api/uyeler/:id
router.get('/:id', authMiddleware, (req, res) => {
  const hedef = parseInt(req.params.id);
  const benimKi = req.kullanici.id === hedef;
  const admin = req.kullanici.admin;

  if (!benimKi && !admin) return res.status(403).json({ hata: 'Yetki yok' });

  const kullanici = db.prepare(`
    SELECT k.id, k.isim, k.kullanici_adi, k.eposta, k.rol_id, k.admin, k.ana_admin, k.baba_admin, k.profil_foto,
           k.hakkinda, k.isim_renk, k.isim_efekt, k.isim_gizli, k.aktif, k.ilk_giris, k.olusturma_tarihi,
           k.github_url, k.linkedin_url,
           k.misafir, k.misafir_yetkiler, k.sistem_yetkileri,
           r.isim as rol_isim, r.harita_dosya, r.renk as rol_renk
    FROM kullanicilar k
    LEFT JOIN roller r ON k.rol_id = r.id
    WHERE k.id = ?
  `).get(hedef);

  if (!kullanici) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });
  res.json(uyeCevap(kullanici, { sonGirisGoster: anaAdminMi(req.kullanici) || benimKi }));
});

// POST /api/uyeler - Admin basvuruyu onaylayip ya da dogrudan uye olusturur
router.post('/', authMiddleware, adminMiddleware, (req, res) => {
  const { isim, kullanici_adi, sifre, rol_id, basvuru_id, admin, misafir, misafir_yetkiler, sistem_yetkileri, haritalar, eposta: rawEposta } = req.body;
  const rolGerekli = req.aktifSistem === SISTEMLER.TEKNOFEST && !misafir;
  if (!isim || !kullanici_adi || !sifre || (rolGerekli && !rol_id)) {
    return res.status(400).json({ hata: 'İsim, kullanıcı adı, şifre ve normal üyeler için rol gerekli' });
  }
  if (admin && !ustAdminMi(req.kullanici)) {
    return res.status(403).json({ hata: 'Admin yetkisi vermek için ana admin olmalısın' });
  }

  const yeniMisafir = admin ? 0 : (misafir ? 1 : 0);
  const yeniMisafirYetkiler = JSON.stringify(yeniMisafir ? temizMisafirYetkileri(misafir_yetkiler) : []);
  const yeniSistemYetkileri = sistemYetkileriString(admin ? [SISTEMLER.TEKNOFEST] : temizSistemYetkileri(sistem_yetkileri));

  const mevcut = db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get(kullanici_adi);
  if (mevcut) return res.status(400).json({ hata: 'Bu kullanıcı adı zaten alınmış' });

  const yeniRolId = rol_id ? Number(rol_id) : null;
  if (yeniRolId) {
    const rol = db.prepare('SELECT id FROM roller WHERE id = ? AND sistem = ?').get(yeniRolId, req.aktifSistem);
    if (!rol) return res.status(400).json({ hata: 'Geçersiz rol' });
  }

  const korumaHatasi = korumaliHaritaKontrol(req, haritaListesiRolIle(haritalar, yeniRolId));
  if (korumaHatasi) return res.status(403).json({ hata: korumaHatasi });

  let epostaDeger = rawEposta ? normalizeEposta(rawEposta) : null;
  if (basvuru_id) {
    const basvuru = db.prepare('SELECT eposta FROM basvurular WHERE id = ?').get(basvuru_id);
    if (basvuru?.eposta) epostaDeger = normalizeEposta(basvuru.eposta);
  }
  if (epostaDeger) {
    if (!gecerliEposta(epostaDeger)) return res.status(400).json({ hata: 'Geçersiz e-posta' });
    if (babaAdminEpostaRezerveMi(epostaDeger) && !basvuru_id) {
      return res.status(400).json({ hata: 'Bu e-posta baba admin için rezerve edilmiş. Başvuru onayı ile ekleyin.' });
    }
    const epostaMevcut = db.prepare('SELECT id FROM kullanicilar WHERE LOWER(TRIM(eposta)) = ?').get(epostaDeger);
    if (epostaMevcut) return res.status(400).json({ hata: 'Bu e-posta başka bir üyede kayıtlı' });
  }

  const hash = bcrypt.hashSync(sifre, 10);
  const sonuc = db.prepare(`
    INSERT INTO kullanicilar (isim, kullanici_adi, sifre_hash, rol_id, admin, ana_admin, misafir, misafir_yetkiler, sistem_yetkileri, eposta, ilk_giris)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 1)
  `).run(isim, kullanici_adi, hash, yeniRolId, admin ? 1 : 0, yeniMisafir, yeniMisafirYetkiler, yeniSistemYetkileri, epostaDeger);
  kullaniciHaritalariniYaz(sonuc.lastInsertRowid, haritalar, yeniRolId);

  if (basvuru_id) {
    db.prepare("UPDATE basvurular SET durum = 'onaylandi' WHERE id = ?").run(basvuru_id);
  }

  db.prepare('INSERT INTO aktiviteler (kullanici_id, tip, mesaj, sistem) VALUES (?, ?, ?, ?)').run(
    req.kullanici.id, 'uye_eklendi', `Admin ${isim} adli uyeyi sisteme ekledi`, req.aktifSistem
  );

  babaAdminSenkronize(db);
  res.status(201).json({ id: sonuc.lastInsertRowid, mesaj: 'Üye oluşturuldu' });
});

// PUT /api/uyeler/:id - Uye guncelle
router.put('/:id', authMiddleware, (req, res) => {
  const hedef = parseInt(req.params.id);
  const benimKi = req.kullanici.id === hedef;
  const admin = req.kullanici.admin;

  if (!benimKi && !admin) return res.status(403).json({ hata: 'Yetki yok' });

  const kullanici = db.prepare('SELECT * FROM kullanicilar WHERE id = ?').get(hedef);
  if (!kullanici) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });

  const {
    isim, hakkinda, isim_renk, isim_efekt, isim_gizli, rol_id, aktif,
    admin: adminYetkisi, ana_admin, misafir, misafir_yetkiler, sistem_yetkileri, haritalar, github_url, linkedin_url, eposta,
  } = req.body;

  let yeniRolId = admin && rol_id !== undefined ? (rol_id ? Number(rol_id) : null) : kullanici.rol_id;
  if (admin && yeniRolId) {
    const rol = db.prepare('SELECT id FROM roller WHERE id = ? AND sistem = ?').get(yeniRolId, req.aktifSistem);
    if (!rol) return res.status(400).json({ hata: 'Gecersiz rol' });
  }
  const yeniAktif = admin && aktif !== undefined ? (aktif ? 1 : 0) : kullanici.aktif;
  let yeniAdmin = kullanici.admin;
  let yeniAnaAdmin = kullanici.ana_admin;
  const babaAdminHedef = !!kullanici.baba_admin;
  let yeniMisafir = kullanici.misafir || 0;
  let yeniMisafirYetkiler = kullanici.misafir_yetkiler || '[]';
  let yeniSistemYetkileri = kullanici.sistem_yetkileri || sistemYetkileriString([SISTEMLER.TEKNOFEST]);

  if (admin && adminYetkisi !== undefined) {
    if (!ustAdminMi(req.kullanici)) {
      return res.status(403).json({ hata: 'Admin yetkisini sadece ana admin değiştirebilir' });
    }
    if (kullanici.ana_admin && !adminYetkisi) {
      return res.status(400).json({ hata: 'Ana adminin admin yetkisi kaldırılamaz. Önce ana adminliği devret.' });
    }
    if (babaAdminHedef && !adminYetkisi) {
      return res.status(400).json({ hata: 'Baba adminin admin yetkisi kaldırılamaz.' });
    }
    const adminSayisi = db.prepare('SELECT COUNT(*) as sayi FROM kullanicilar WHERE admin = 1 AND aktif = 1').get();
    if (kullanici.admin && !adminYetkisi && adminSayisi.sayi <= 1) {
      return res.status(400).json({ hata: 'En az bir aktif admin kalmalı' });
    }
    yeniAdmin = adminYetkisi ? 1 : 0;
    if (yeniAdmin) {
      yeniMisafir = 0;
      yeniMisafirYetkiler = '[]';
    }
  }

  if (admin && ana_admin !== undefined) {
    if (!ustAdminMi(req.kullanici)) {
      return res.status(403).json({ hata: 'Ana adminliği sadece mevcut ana admin devredebilir' });
    }
    if (!ana_admin) {
      return res.status(400).json({ hata: 'Ana adminlik kaldırılamaz, sadece başka üyeye devredilebilir' });
    }
    if (!anaAdminDevredilebilirMi(kullanici)) {
      return res.status(400).json({ hata: 'Ana adminlik baba admin hesabına devredilemez. Farklı kişiler olmalı.' });
    }
    yeniAnaAdmin = 1;
    yeniAdmin = 1;
    yeniMisafir = 0;
    yeniMisafirYetkiler = '[]';
  }

  if (admin && misafir !== undefined) {
    if (kullanici.ana_admin && misafir) {
      return res.status(400).json({ hata: 'Ana admin misafir yapilamaz' });
    }
    yeniMisafir = misafir ? 1 : 0;
    if (yeniMisafir) {
      yeniAdmin = 0;
      yeniAnaAdmin = 0;
      yeniMisafirYetkiler = JSON.stringify(temizMisafirYetkileri(misafir_yetkiler));
    } else {
      yeniMisafirYetkiler = '[]';
    }
  } else if (admin && yeniMisafir && misafir_yetkiler !== undefined) {
    yeniMisafirYetkiler = JSON.stringify(temizMisafirYetkileri(misafir_yetkiler));
  }

  if (admin && sistem_yetkileri !== undefined && !yeniAdmin) {
    yeniSistemYetkileri = sistemYetkileriString(temizSistemYetkileri(sistem_yetkileri));
  }

  if (kullanici.ana_admin && yeniAktif !== 1) {
    return res.status(400).json({ hata: 'Ana admin pasif yapılamaz. Önce ana adminliği devret.' });
  }
  if (babaAdminHedef && yeniAktif !== 1) {
    return res.status(400).json({ hata: 'Baba admin pasif yapılamaz.' });
  }

  let yeniEposta = kullanici.eposta;
  if (admin && eposta !== undefined) {
    const ham = eposta ? normalizeEposta(eposta) : null;
    if (ham && !gecerliEposta(ham)) return res.status(400).json({ hata: 'Geçersiz e-posta' });
    // Baba admin e-postası bir kez ayarlandıktan sonra değiştirilemez; ilk kez (boşken) ayarlamaya izin ver.
    const mevcutEposta = normalizeEposta(kullanici.eposta);
    if (babaAdminHedef && mevcutEposta && ham !== mevcutEposta) {
      return res.status(400).json({ hata: 'Baba admin e-postası değiştirilemez.' });
    }
    if (ham && babaAdminEpostaRezerveMi(ham) && !babaAdminHedef) {
      return res.status(400).json({ hata: 'Bu e-posta baba admin için rezerve edilmiş.' });
    }
    if (ham) {
      const epostaMevcut = db.prepare('SELECT id FROM kullanicilar WHERE LOWER(TRIM(eposta)) = ? AND id != ?').get(ham, hedef);
      if (epostaMevcut) return res.status(400).json({ hata: 'Bu e-posta başka bir üyede kayıtlı' });
    }
    yeniEposta = ham;
  }

  const yeniIsim = isim ?? kullanici.isim;
  const yeniHakkinda = hakkinda ?? kullanici.hakkinda;
  const yeniIsimRenk = isim_renk ?? kullanici.isim_renk ?? '#10B981';
  const yeniIsimEfekt = isim_efekt ?? kullanici.isim_efekt ?? 'duz';
  const hedefUstAdmin = yeniAnaAdmin === 1 || babaAdminHedef;
  if (ANA_ADMIN_EFEKTLERI.has(yeniIsimEfekt) && !hedefUstAdmin) {
    return res.status(403).json({ hata: 'Bu isim efekti sadece ana admin veya baba admin tarafindan kullanilabilir' });
  }
  const yeniIsimGizli = isim_gizli !== undefined ? (isim_gizli ? 1 : 0) : kullanici.isim_gizli;
  const yeniGithub = github_url !== undefined ? (String(github_url).trim() || null) : kullanici.github_url;
  const yeniLinkedin = linkedin_url !== undefined ? (String(linkedin_url).trim() || null) : kullanici.linkedin_url;
  let sonrakiHaritalar = null;
  if (admin && (haritalar !== undefined || rol_id !== undefined)) {
    const mevcutHaritalar = kullaniciHaritalari(hedef).map((h) => h.harita_dosya);
    sonrakiHaritalar = haritaListesiRolIle(haritalar !== undefined ? haritalar : mevcutHaritalar, yeniRolId);
    const korumaHatasi = korumaliHaritaKontrol(req, sonrakiHaritalar, mevcutHaritalar);
    if (korumaHatasi) return res.status(403).json({ hata: korumaHatasi });
  }

  const guncelle = db.transaction(() => {
    if (ana_admin === true && ustAdminMi(req.kullanici)) {
      db.prepare('UPDATE kullanicilar SET ana_admin = 0 WHERE ana_admin = 1').run();
    }
    db.prepare(`
      UPDATE kullanicilar SET isim = ?, hakkinda = ?, isim_renk = ?, isim_efekt = ?, isim_gizli = ?,
      rol_id = ?, aktif = ?, admin = ?, ana_admin = ?, misafir = ?, misafir_yetkiler = ?, sistem_yetkileri = ?, eposta = ?, github_url = ?, linkedin_url = ? WHERE id = ?
    `).run(
      yeniIsim, yeniHakkinda, yeniIsimRenk, yeniIsimEfekt, yeniIsimGizli,
      yeniRolId, yeniAktif, yeniAdmin, yeniAnaAdmin, yeniMisafir, yeniMisafirYetkiler, yeniSistemYetkileri, yeniEposta, yeniGithub, yeniLinkedin, hedef
    );
    if (admin && (haritalar !== undefined || rol_id !== undefined)) {
      kullaniciHaritalariniYaz(hedef, sonrakiHaritalar, null);
    }
  });

  guncelle();
  if (admin && eposta !== undefined) babaAdminSenkronize(db);
  res.json({ mesaj: 'Güncellendi' });
});

// DELETE /api/uyeler/:id - Admin uye siler
router.delete('/:id', authMiddleware, adminMiddleware, (req, res) => {
  const hedef = parseInt(req.params.id);
  const kullanici = db.prepare('SELECT * FROM kullanicilar WHERE id = ?').get(hedef);
  if (!kullanici) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });
  if (kullanici.id === req.kullanici.id) return res.status(400).json({ hata: 'Kendi hesabını silemezsin' });
  if (kullanici.ana_admin) return res.status(400).json({ hata: 'Ana admin silinemez. Önce ana adminliği devret.' });
  if (kullanici.baba_admin) return res.status(400).json({ hata: 'Baba admin silinemez.' });
  if (kullanici.admin) return res.status(400).json({ hata: 'Admin kullanıcılar silinemez. Önce admin yetkisini kaldır.' });

  // foreign_keys=ON olduğu için kullanıcıya bağlı tüm satırlar, kullanıcı silinmeden
  // önce ya silinmeli (kişisel içerik) ya da sahipliği boşaltılmalı (paylaşılan yapı);
  // aksi halde FK kısıtı silmeyi engeller.
  const sil = db.transaction(() => {
    db.prepare('DELETE FROM pano_okunma WHERE kullanici_id = ?').run(hedef);
    db.prepare(`
      DELETE FROM aktiviteler
      WHERE (kaynak_turu = 'pano_notu' AND kaynak_id IN (
        SELECT id FROM pano_notlari WHERE kullanici_id = ?
      ))
      OR (tip = 'pano' AND kullanici_id = ?)
    `).run(hedef, hedef);
    db.prepare('DELETE FROM pano_notlari WHERE kullanici_id = ?').run(hedef);
    db.prepare('DELETE FROM bildirimler WHERE kullanici_id = ?').run(hedef);
    db.prepare('DELETE FROM konu_ilerlemesi WHERE kullanici_id = ?').run(hedef);
    db.prepare('DELETE FROM gorevler WHERE atanan_id = ? OR atayan_id = ?').run(hedef, hedef);
    // Kişisel içerik silinir (kaynak_dosyalari, kaynaklar silinince ON DELETE CASCADE ile gider).
    db.prepare('DELETE FROM yorumlar WHERE kullanici_id = ?').run(hedef);
    db.prepare('DELETE FROM kaynaklar WHERE ekleyen_id = ?').run(hedef);
    db.prepare('DELETE FROM yardim_talepleri WHERE isteyen_id = ?').run(hedef);
    // Paylaşılan yapı korunur, sahiplik boşaltılır.
    db.prepare('UPDATE yardim_talepleri SET yardimci_id = NULL WHERE yardimci_id = ?').run(hedef);
    db.prepare('UPDATE gruplar SET olusturan_id = NULL WHERE olusturan_id = ?').run(hedef);
    db.prepare('UPDATE duyurular SET admin_id = NULL WHERE admin_id = ?').run(hedef);
    db.prepare('UPDATE aktiviteler SET kullanici_id = NULL WHERE kullanici_id = ?').run(hedef);
    db.prepare('DELETE FROM kullanicilar WHERE id = ?').run(hedef);
  });

  try {
    sil();
    res.json({ mesaj: 'Üye silindi' });
  } catch (err) {
    console.error('Üye silme hatası:', err);
    res.status(500).json({ hata: 'Üye silinemedi' });
  }
});

module.exports = router;
