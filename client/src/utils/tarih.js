import { formatDistanceToNow } from 'date-fns';
import { tr } from 'date-fns/locale';

export function sqliteTarihiOku(tarih) {
  if (!tarih) return new Date();
  if (typeof tarih === 'string' && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(tarih)) {
    return new Date(`${tarih.replace(' ', 'T')}Z`);
  }
  return new Date(tarih);
}

export function goreceliZaman(tarih) {
  return formatDistanceToNow(sqliteTarihiOku(tarih), { addSuffix: true, locale: tr });
}

export function cevrimiciMi(tarih, dakika = 10) {
  if (!tarih) return false;
  const fark = Date.now() - sqliteTarihiOku(tarih).getTime();
  return fark <= dakika * 60 * 1000;
}
