function normalizeEposta(eposta) {
  return (eposta || '').trim().toLowerCase();
}

/** Üst düzey yetki: ana admin veya baba admin. */
function ustAdminMi(kullanici) {
  return !!(kullanici?.ana_admin || kullanici?.baba_admin);
}

function anaAdminMi(kullanici) {
  return !!kullanici?.ana_admin;
}

function babaAdminMi(kullanici) {
  return !!kullanici?.baba_admin;
}

function babaAdminEposta() {
  return normalizeEposta(process.env.BABA_ADMIN_EPOSTA);
}

/**
 * Baba admin kullanıcı adları (varsayılan: kurucu, Kurucu).
 * BABA_ADMIN_KULLANICILAR env'i ile virgülle ayrılarak override edilebilir.
 */
function babaAdminKullanicilar() {
  const ham = process.env.BABA_ADMIN_KULLANICILAR;
  const liste = (ham && ham.trim())
    ? ham.split(',').map((k) => k.trim()).filter(Boolean)
    : ['kurucu', 'Kurucu'];
  // Büyük/küçük harf duyarsız eşleştirme için normalize edilmiş set.
  return [...new Set(liste.map((k) => k.toLowerCase()))];
}

function babaAdminEpostaRezerveMi(eposta) {
  const hedef = babaAdminEposta();
  return !!hedef && normalizeEposta(eposta) === hedef;
}

/** Ana admin devri — baba admin hesabına asla verilmez (farklı kişiler). */
function anaAdminDevredilebilirMi(kullanici) {
  return !kullanici?.baba_admin;
}

/**
 * Baba admin senkronu — baba_admin bayrağını yeniden hesaplar.
 * Eşleşme: kullanıcı adı baba admin listesinde (kurucu/Kurucu) VEYA
 * (geriye uyumluluk) e-postası BABA_ADMIN_EPOSTA ile aynı olan aktif hesaplar.
 * Birden fazla baba admin desteklenir.
 * @returns {number[]} baba admin yapılan kullanıcı id'leri
 */
function babaAdminSenkronize(db) {
  db.prepare('UPDATE kullanicilar SET baba_admin = 0 WHERE baba_admin = 1').run();

  const kullaniciListesi = babaAdminKullanicilar(); // normalize (lowercase)
  const hedefEposta = babaAdminEposta();

  const kosullar = [];
  const parametreler = [];

  if (kullaniciListesi.length > 0) {
    const yerTutucu = kullaniciListesi.map(() => '?').join(', ');
    kosullar.push(`LOWER(TRIM(kullanici_adi)) IN (${yerTutucu})`);
    parametreler.push(...kullaniciListesi);
  }
  if (hedefEposta) {
    kosullar.push('LOWER(TRIM(eposta)) = ?');
    parametreler.push(hedefEposta);
  }

  if (kosullar.length === 0) return [];

  const hedefler = db.prepare(`
    SELECT id FROM kullanicilar
    WHERE aktif = 1 AND (${kosullar.join(' OR ')})
  `).all(...parametreler);

  if (hedefler.length === 0) return [];

  const guncelle = db.prepare(`
    UPDATE kullanicilar SET baba_admin = 1, admin = 1, aktif = 1, ana_admin = 0 WHERE id = ?
  `);
  for (const h of hedefler) guncelle.run(h.id);

  return hedefler.map((h) => h.id);
}

module.exports = {
  normalizeEposta,
  ustAdminMi,
  anaAdminMi,
  babaAdminMi,
  babaAdminEposta,
  babaAdminKullanicilar,
  babaAdminEpostaRezerveMi,
  anaAdminDevredilebilirMi,
  babaAdminSenkronize,
};
