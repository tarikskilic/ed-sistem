const express = require('express');
const { db } = require('../db/database');

const router = express.Router();

// GET /api/health — public sağlık kontrolü
router.get('/', (req, res) => {
  let dbOk = true;
  try {
    db.prepare('SELECT 1 as ok').get();
  } catch {
    dbOk = false;
  }

  const payload = {
    status: dbOk ? 'ok' : 'degraded',
    uptime_s: Math.floor(process.uptime()),
    db: dbOk ? 'ok' : 'error',
    timestamp: new Date().toISOString(),
  };

  res.status(dbOk ? 200 : 503).json(payload);
});

module.exports = router;
