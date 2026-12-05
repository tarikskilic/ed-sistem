export const MISAFIR_SAYFALARI = [
  { key: 'panel', path: '/panel', label: 'Panel' },
  { key: 'harita', path: '/harita', label: 'Benim Haritam' },
  { key: 'ekip-ilerlemesi', path: '/ekip-ilerlemesi', label: 'Ekip İlerlemesi' },
  { key: 'ortak-egitim', path: '/ortak-egitim', label: 'Ortak Eğitim' },
  { key: 'gorevler', path: '/gorevler', label: 'Görevler' },
  { key: 'eh-konfigurator', path: '/eh-konfigurator', label: 'EH Sistem Konfigurator' },
  { key: 'pano', path: '/pano', label: 'Pano' },
  { key: 'yardim', path: '/yardim', label: 'Yardım' },
  { key: 'forum', path: '/forum', label: 'Forum arşivi' },
  { key: 'kaynaklar', path: '/kaynaklar', label: 'Kaynaklar' },
];

export function misafirYetkiListesi(kullanici) {
  if (!kullanici?.misafir) return null;
  if (Array.isArray(kullanici.misafir_yetkiler)) return kullanici.misafir_yetkiler;
  if (typeof kullanici.misafir_yetkiler === 'string') {
    try {
      const parsed = JSON.parse(kullanici.misafir_yetkiler);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function misafirSayfayaGirebilir(kullanici, sayfa) {
  const yetkiler = misafirYetkiListesi(kullanici);
  if (!yetkiler) return true;
  return yetkiler.includes(sayfa);
}

export function ilkMisafirSayfasi(kullanici) {
  const yetkiler = misafirYetkiListesi(kullanici) || [];
  const sayfa = MISAFIR_SAYFALARI.find((item) => yetkiler.includes(item.key));
  return sayfa?.path || '/profil';
}
