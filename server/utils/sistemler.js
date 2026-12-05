const SISTEMLER = {
  TEKNOFEST: 'teknofest',
  MODU_GRID: 'modu-grid',
};

const SISTEM_LISTESI = [
  { id: SISTEMLER.TEKNOFEST, ad: 'Teknofest 2026', marka: 'ED Sistem', alt: 'Teknofest 2026' },
  { id: SISTEMLER.MODU_GRID, ad: 'MODU-GRID', marka: 'MODU-GRID', alt: 'Proje Yonetim Sistemi' },
];

function sistemGecerliMi(sistem) {
  return SISTEM_LISTESI.some((s) => s.id === sistem);
}

function sistemYetkileriParse(deger) {
  try {
    const parsed = JSON.parse(deger || '[]');
    return Array.isArray(parsed) ? parsed.filter(sistemGecerliMi) : [];
  } catch {
    return [];
  }
}

function sistemYetkileriString(yetkiler) {
  const temiz = Array.from(new Set((yetkiler || []).filter(sistemGecerliMi)));
  return JSON.stringify(temiz.length > 0 ? temiz : [SISTEMLER.TEKNOFEST]);
}

function kullaniciSistemleri(kullanici) {
  if (!kullanici) return [];
  if (kullanici.admin || kullanici.ana_admin || kullanici.baba_admin) {
    return SISTEM_LISTESI.map((s) => s.id);
  }
  return sistemYetkileriParse(kullanici.sistem_yetkileri);
}

function sistemeGirebilirMi(kullanici, sistem) {
  if (!sistemGecerliMi(sistem)) return false;
  return kullaniciSistemleri(kullanici).includes(sistem);
}

function aktifSistemAl(req) {
  const istenen = req.headers['x-aktif-sistem'] || req.query?.sistem || SISTEMLER.TEKNOFEST;
  return sistemGecerliMi(istenen) ? istenen : SISTEMLER.TEKNOFEST;
}

module.exports = {
  SISTEMLER,
  SISTEM_LISTESI,
  sistemGecerliMi,
  sistemYetkileriParse,
  sistemYetkileriString,
  kullaniciSistemleri,
  sistemeGirebilirMi,
  aktifSistemAl,
};
