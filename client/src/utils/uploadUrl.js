import { useEffect, useState } from 'react';

// Yüklenen dosyalara erişim: session JWT'sini URL'de TAŞIMAYIZ. Bunun yerine
// sunucudan kısa ömürlü, tek-dosyaya scope'lu HMAC imzalı URL alırız.

const base = () => (process.env.REACT_APP_API_URL || '/api').replace(/\/api$/, '');

// path → { url, exp } önbelleği; süre dolmadan yeniden kullanılır.
const onbellek = new Map();

const imzalanmali = (path) => typeof path === 'string' && path.startsWith('/uploads');

// İmzalı tam URL'yi döndürür (önbellekli). İmza gerektirmeyen yolları aynen geçer.
export async function imzaliUrlAl(path) {
  if (!path || path.startsWith('http') || !imzalanmali(path)) return path;

  const aktifSistem = localStorage.getItem('aktif_sistem') || 'teknofest';
  const onbellekAnahtari = `${aktifSistem}::${path}`;
  const mevcut = onbellek.get(onbellekAnahtari);
  if (mevcut && mevcut.exp - Date.now() > 30_000) return mevcut.url;

  const token = localStorage.getItem('token');
  const res = await fetch(`${base()}/api/uploads/imza?path=${encodeURIComponent(path)}`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-Aktif-Sistem': aktifSistem,
    },
  });
  if (!res.ok) throw new Error('İmzalı bağlantı alınamadı');

  const govde = await res.json();
  const rel = (govde.data ?? govde).url; // apiEnvelope zarfını çöz
  const url = `${base()}${rel}`;
  const eslesme = /[?&]exp=(\d+)/.exec(url);
  onbellek.set(onbellekAnahtari, { url, exp: eslesme ? Number(eslesme[1]) : Date.now() + 60_000 });
  return url;
}

// React hook: <img src> için imzalı URL. Yüklenene kadar null döner.
export function useUploadUrl(path) {
  const [url, setUrl] = useState(() => (imzalanmali(path) ? null : path || null));

  useEffect(() => {
    let iptal = false;
    if (!imzalanmali(path)) {
      setUrl(path || null);
      return undefined;
    }
    imzaliUrlAl(path)
      .then((u) => { if (!iptal) setUrl(u); })
      .catch(() => { if (!iptal) setUrl(null); });
    return () => { iptal = true; };
  }, [path]);

  return url;
}
