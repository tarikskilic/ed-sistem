/** Üst düzey yetki: ana admin veya baba admin. */
export function ustAdminMi(kullanici) {
  return !!(kullanici?.ana_admin || kullanici?.baba_admin);
}

export function anaAdminMi(kullanici) {
  return !!kullanici?.ana_admin;
}

export function babaAdminMi(kullanici) {
  return !!kullanici?.baba_admin;
}

/** Ana admin devri — baba admin hesabına verilemez. */
export function anaAdminDevredilebilirMi(kullanici) {
  return !kullanici?.baba_admin;
}
