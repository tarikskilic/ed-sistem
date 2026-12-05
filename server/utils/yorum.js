// Yorum kimlik maskeleme — paylaşılan yardımcı.
// isim_gizli olan üyenin görünen kimliğini, admin olmayan ve kendisi olmayan
// izleyiciye gizler. Pano/üye listesindeki maskelemeyle tutarlıdır; ek olarak
// profil fotoğrafı ve isim stilini de boşaltır (foto da kimliği ele verir).
//
// Beklenen yorum alanları: { kullanici_id, isim, profil_foto, isim_renk,
//   isim_efekt, isim_gizli, ... }. Dönüşte isim_gizli alanı her zaman ayıklanır
// (istemciye sızdırılmaz).

function yorumMaskele(yorum, izleyen) {
  const { isim_gizli, ...temiz } = yorum;
  const gizli = !izleyen.admin && isim_gizli && yorum.kullanici_id !== izleyen.id;
  if (!gizli) return temiz;
  return { ...temiz, isim: null, profil_foto: null, isim_renk: null, isim_efekt: null };
}

module.exports = { yorumMaskele };
