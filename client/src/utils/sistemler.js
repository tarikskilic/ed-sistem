export const SISTEMLER = {
  TEKNOFEST: 'teknofest',
  MODU_GRID: 'modu-grid',
};

export const SISTEM_LISTESI = [
  { id: SISTEMLER.TEKNOFEST, ad: 'Teknofest 2026', marka: 'ED Sistem', alt: 'Teknofest 2026' },
  { id: SISTEMLER.MODU_GRID, ad: 'MODU-GRID', marka: 'MODU-GRID', alt: 'Proje Yönetim Sistemi' },
];

export const MODU_GRID_PASIF_SAYFALAR = new Set([
  'harita',
  'ekip-ilerlemesi',
  'ortak-egitim',
  'eh-konfigurator',
  'forum',
]);

export function sistemBilgisi(id) {
  return SISTEM_LISTESI.find((s) => s.id === id) || SISTEM_LISTESI[0];
}

export function sistemGecerliMi(id) {
  return SISTEM_LISTESI.some((s) => s.id === id);
}

export function moduGridMi(id) {
  return id === SISTEMLER.MODU_GRID;
}
