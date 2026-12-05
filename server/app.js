require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { uploadAuth } = require('./middleware/uploadAuth');
const requestLogger = require('./middleware/requestLogger');
const apiEnvelope = require('./middleware/apiEnvelope');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(cors({ origin: ['http://localhost:3000', 'http://localhost:3001'], credentials: true }));
  app.use(express.json());
  app.use(requestLogger);
  app.use(apiEnvelope);

  app.use('/uploads', uploadAuth, express.static(path.join(__dirname, 'uploads')));

  app.use('/api/uploads', require('./routes/uploads'));
  app.use('/api/health', require('./routes/health'));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/basvuru', require('./routes/basvuru'));
  app.use('/api/roller', require('./routes/roller'));
  app.use('/api/gruplar', require('./routes/gruplar'));
  app.use('/api/grubum', require('./routes/grubum'));
  app.use('/api/uyeler', require('./routes/uyeler'));
  app.use('/api/gorevler', require('./routes/gorevler'));
  app.use('/api/harita', require('./routes/harita'));
  app.use('/api/ortak-egitim', require('./routes/ortakEgitim'));
  app.use('/api/pano', require('./routes/pano'));
  app.use('/api/yardim', require('./routes/yardim'));
  app.use('/api/kaynaklar', require('./routes/kaynaklar'));
  app.use('/api/duyurular', require('./routes/duyurular'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api/profil', require('./routes/profil'));
  app.use('/api/guncellemeler', require('./routes/guncellemeler'));
  app.use('/api/forum', require('./routes/forum'));

  return app;
}

module.exports = { createApp };
