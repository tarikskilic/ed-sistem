// Service worker kaydı (sessiz güncelleme).
// Sadece production build'de ve tarayıcı destekliyorsa çalışır.
// Yeni sürüm arka planda iner, bir sonraki açılışta aktif olur (kullanıcı rahatsız edilmez).

const isLocalhost = Boolean(
  window.location.hostname === 'localhost' ||
    window.location.hostname === '[::1]' ||
    /^127(?:\.\d{1,3}){3}$/.test(window.location.hostname)
);

export function register() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) {
    return;
  }

  // public/ kökünden servis edilir -> scope '/'
  const swUrl = `${process.env.PUBLIC_URL || ''}/service-worker.js`;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(swUrl)
      .then((registration) => {
        registration.onupdatefound = () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.onstatechange = () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              // Yeni içerik hazır; sessiz -> sonraki açılışta devreye girer.
              // eslint-disable-next-line no-console
              console.log('[PWA] Yeni sürüm hazır, bir sonraki açılışta aktif olacak.');
            }
          };
        };
      })
      .catch((error) => {
        // eslint-disable-next-line no-console
        console.error('[PWA] Service worker kaydı başarısız:', error);
      });
  });

  if (isLocalhost) {
    // Localhost'ta beklenmedik kayıt olmasın diye bilgi amaçlı.
    // (production değilse zaten yukarıda return ettik)
  }
}

export function unregister() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((registration) => registration.unregister())
      .catch((error) => {
        // eslint-disable-next-line no-console
        console.error(error.message);
      });
  }
}
