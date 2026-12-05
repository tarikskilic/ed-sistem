#!/usr/bin/env node
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { yedekAl, BACKUP_DIR } = require('../db/backup');

const sonuc = yedekAl();
if (sonuc.ok) {
  console.log(`Yedek alındı: ${sonuc.dosya}`);
  console.log(`Klasör: ${BACKUP_DIR} (${sonuc.sayi} yedek tutuluyor)`);
  process.exit(0);
}

console.error('Yedek alınamadı:', sonuc.hata);
process.exit(1);
