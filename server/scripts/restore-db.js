#!/usr/bin/env node
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const path = require('path');
const { yedekGeriYukle, yedekListesi, BACKUP_DIR } = require('../db/backup');

const arg = process.argv[2];

if (!arg || arg === '--list') {
  const liste = yedekListesi();
  if (liste.length === 0) {
    console.log(`Yedek yok (${BACKUP_DIR})`);
    process.exit(0);
  }
  console.log('Mevcut yedekler:');
  for (const y of liste) {
    console.log(`  ${y.ad}  ${(y.boyut / 1024).toFixed(1)} KB  ${y.mtime}`);
  }
  if (!arg) {
    console.error('\nKullanım: npm run restore -- <yedek-dosyasi veya ad>');
    process.exit(1);
  }
  process.exit(0);
}

const kaynak = arg.includes(path.sep) ? arg : path.join(BACKUP_DIR, arg);
const sonuc = yedekGeriYukle(kaynak);

if (sonuc.ok) {
  console.log(`Veritabanı geri yüklendi: ${sonuc.dosya}`);
  if (sonuc.on_yedek) console.log(`Önceki DB yedeklendi: ${sonuc.on_yedek}`);
  console.log('Sunucuyu yeniden başlatın.');
  process.exit(0);
}

console.error('Geri yükleme başarısız:', sonuc.hata);
process.exit(1);
