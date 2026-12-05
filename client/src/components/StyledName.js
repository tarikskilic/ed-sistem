export const ISIM_RENKLERI = ['#10B981', '#60A5FA', '#A78BFA', '#F59E0B', '#F472B6', '#F87171'];

export const ISIM_EFEKTLERI = [
  { id: 'duz', label: 'Düz' },
  { id: 'parlak', label: 'Parlak' },
  { id: 'neon', label: 'Neon' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'pulse', label: 'Yavaş parıltı' },
  { id: 'rainbow', label: 'Renk akışı' },
  { id: 'scan', label: 'Tarama' },
  { id: 'fire', label: 'Alev' },
  { id: 'ice', label: 'Buz' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'signal', label: 'Signal Wave', anaAdmin: true },
  { id: 'radar', label: 'Radar Sweep', anaAdmin: true },
  { id: 'matrix', label: 'Matrix', anaAdmin: true },
  { id: 'gold', label: 'Gold Shimmer', anaAdmin: true },
];

export default function StyledName({ kullanici, children, className = '' }) {
  const renk = kullanici?.isim_renk || '#10B981';
  const efekt = kullanici?.isim_efekt || 'duz';
  const ad = children || kullanici?.isim || 'Gizli Üye';

  return (
    <span
      className={`styled-name styled-name-${efekt} ${className}`}
      style={{ '--name-color': renk }}
    >
      {ad}
    </span>
  );
}
