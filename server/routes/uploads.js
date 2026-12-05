const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const { imzaUret } = require('../utils/uploadSign');

const router = express.Router();

// GET /api/uploads/imza?path=/uploads/...  →  { url: "/uploads/...?exp=&sig=" }
// Yalnızca giriş yapmış kullanıcı imzalı URL üretebilir. İmza, tek dosya yoluna
// scope'lu ve kısa ömürlüdür; istemci bunu <img>/<a> için kullanır.
router.get('/imza', authMiddleware, (req, res) => {
  const yol = String(req.query.path || '');

  // Path traversal ve kapsam kontrolü: yalnızca /uploads/ altı, ".." yok.
  if (!yol.startsWith('/uploads/') || yol.includes('..')) {
    return res.status(400).json({ hata: 'Geçersiz dosya yolu' });
  }

  const { exp, sig } = imzaUret(yol);
  const ayrac = yol.includes('?') ? '&' : '?';
  res.json({ url: `${yol}${ayrac}exp=${exp}&sig=${sig}` });
});

module.exports = router;
