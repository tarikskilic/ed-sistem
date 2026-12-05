import { Bot, Cpu, Radio, Rocket, Satellite, Shield, Zap, Code2 } from 'lucide-react';
import { useUploadUrl } from '../utils/uploadUrl';

export const HAZIR_AVATARLAR = [
  { id: 'avatar:rocket', label: 'Roket', renk: '#185FA5', icon: Rocket },
  { id: 'avatar:cpu', label: 'Çip', renk: '#0F6E56', icon: Cpu },
  { id: 'avatar:radio', label: 'RF', renk: '#854F0B', icon: Radio },
  { id: 'avatar:bot', label: 'Bot', renk: '#6D5BFF', icon: Bot },
  { id: 'avatar:code', label: 'Kod', renk: '#2563EB', icon: Code2 },
  { id: 'avatar:bolt', label: 'Enerji', renk: '#D97706', icon: Zap },
  { id: 'avatar:satellite', label: 'Uydu', renk: '#0E7490', icon: Satellite },
  { id: 'avatar:shield', label: 'Kalkan', renk: '#334155', icon: Shield },
];

export function avatarBilgisi(id) {
  return HAZIR_AVATARLAR.find((avatar) => avatar.id === id);
}

export default function Avatar({ kullanici, size = 80, className = '' }) {
  const profilFoto = kullanici?.profil_foto;
  const hazirAvatar = avatarBilgisi(profilFoto);
  // Hook koşulsuz çağrılmalı; hazır avatar/boş için imzalama yapılmaz (null gelir).
  const fotoUrl = useUploadUrl(hazirAvatar ? null : profilFoto);
  const initial = (kullanici?.isim || '?')[0]?.toUpperCase();
  const fallbackRenk = kullanici?.rol_renk || kullanici?.isim_renk || '#185FA5';
  const efekt = kullanici?.isim_efekt || 'duz';
  const efektClass = `avatar-effect avatar-effect-${efekt}`;
  const ortakStil = { width: size, height: size, '--avatar-color': kullanici?.isim_renk || fallbackRenk };

  if (hazirAvatar) {
    const Icon = hazirAvatar.icon;
    return (
      <div
        className={`rounded-full text-white flex items-center justify-center font-bold ring-2 ring-white/10 ${efektClass} ${className}`}
        style={{ ...ortakStil, backgroundColor: hazirAvatar.renk }}
      >
        <Icon size={Math.round(size * 0.48)} strokeWidth={2.2} />
      </div>
    );
  }

  if (profilFoto && fotoUrl) {
    return (
      <img
        src={fotoUrl}
        alt="Profil"
        className={`rounded-full object-cover ring-2 ring-white/10 ${efektClass} ${className}`}
        style={ortakStil}
      />
    );
  }

  return (
    <div
      className={`rounded-full text-white flex items-center justify-center font-bold ring-2 ring-white/10 ${efektClass} ${className}`}
      style={{ ...ortakStil, fontSize: Math.round(size * 0.32), backgroundColor: fallbackRenk }}
    >
      {initial}
    </div>
  );
}
