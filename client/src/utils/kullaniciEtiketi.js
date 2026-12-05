export function kullaniciRolEtiketi(kullanici) {
  if (kullanici?.rol_isim) return kullanici.rol_isim;
  if (kullanici?.admin) return 'Admin';
  if (kullanici?.misafir) return 'Misafir';
  return 'Üye';
}
