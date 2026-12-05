// /uploads statik dosyalarına erişim koruması.
// Session JWT'si YERİNE kısa ömürlü HMAC imzalı URL doğrular (?exp=&sig=).
// İmza tek dosya yoluna scope'ludur; sızsa bile hesap ele geçmez.

const { imzaDogrula } = require('../utils/uploadSign');

function uploadAuth(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ hata: 'Yalnızca GET/HEAD desteklenir' });
  }

  // İmza tek dosyaya bağlı; URL loglara/Referer'a sızsa bile sınırlı zarar.
  // Yine de Referer sızıntısını engelle.
  res.setHeader('Referrer-Policy', 'no-referrer');

  // Kanonik yol: mount öneki (/uploads) + dosya yolu. İmza bu biçimde üretilir.
  // Bozuk URL kodlaması decodeURIComponent'i fırlatabilir → 400 ile yakala.
  let yol;
  try {
    yol = decodeURIComponent(req.baseUrl + req.path);
  } catch {
    return res.status(400).json({ hata: 'Geçersiz dosya yolu' });
  }
  const { exp, sig } = req.query;
  if (!exp || !sig) {
    return res.status(401).json({ hata: 'Dosyaya erişmek için imzalı bağlantı gerekli' });
  }

  if (!imzaDogrula(yol, exp, sig)) {
    return res.status(401).json({ hata: 'Geçersiz veya süresi dolmuş bağlantı' });
  }

  next();
}

module.exports = { uploadAuth };
