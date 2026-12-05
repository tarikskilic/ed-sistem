/**
 * SEC-1 prod migration.
 *
 * Eski kod, varsayılan admin'i `ilk_giris=0` ile (ve her açılışta 0'a çekerek)
 * seed ediyordu — yani zaten deploy edilmiş kurulumlarda admin, zayıf/varsayılan
 * parolayla ve zorunlu değişim olmadan duruyor. Bu script admin'i `ilk_giris=1`
 * yapar; admin bir sonraki girişinde parolasını değiştirmeye zorlanır.
 *
 * Opsiyonel: MIGRATE_ADMIN_PASSWORD env değişkeni verilirse admin parolası da
 * sıfırlanır (admin mevcut parolasını bilmiyorsa).
 *
 * Çalıştırma (server/ dizininden):
 *   node scripts/fix-admin-ilk-giris.js
 *   MIGRATE_ADMIN_PASSWORD="$(openssl rand -base64 18)" node scripts/fix-admin-ilk-giris.js
 *
 * Idempotent: tekrar çalıştırmak güvenlidir.
 */
const bcrypt = require('bcryptjs');
const { db } = require('../db/database');

const adminlar = db.prepare('SELECT id, kullanici_adi, ilk_giris FROM kullanicilar WHERE admin = 1').all();
if (adminlar.length === 0) {
  console.log('Admin bulunamadı, yapılacak bir şey yok.');
  process.exit(0);
}

const yeniParola = process.env.MIGRATE_ADMIN_PASSWORD;
const setIlk = db.prepare('UPDATE kullanicilar SET ilk_giris = 1 WHERE id = ?');
const setParola = db.prepare('UPDATE kullanicilar SET sifre_hash = ?, ilk_giris = 1 WHERE id = ?');

for (const a of adminlar) {
  if (yeniParola) {
    setParola.run(bcrypt.hashSync(yeniParola, 10), a.id);
    console.log(`admin '${a.kullanici_adi}' (id=${a.id}): parola sıfırlandı + ilk_giris=1`);
  } else {
    setIlk.run(a.id);
    console.log(`admin '${a.kullanici_adi}' (id=${a.id}): ilk_giris ${a.ilk_giris} -> 1`);
  }
}
console.log('Tamam. Adminler ilk girişte parola değiştirmeye zorlanacak.');
