const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers');
const {
  babaAdminSenkronize,
  babaAdminKullanicilar,
  ustAdminMi,
} = require('../utils/ustAdmin');

function ekleKullanici(db, kullanici_adi, opts = {}) {
  const { eposta = null, aktif = 1, admin = 0 } = opts;
  return db
    .prepare(
      `INSERT INTO kullanicilar (isim, kullanici_adi, sifre_hash, admin, aktif, ilk_giris, eposta)
       VALUES (?, ?, 'x', ?, ?, 0, ?)`
    )
    .run(kullanici_adi, kullanici_adi, admin ? 1 : 0, aktif, eposta).lastInsertRowid;
}

function babaAdminMiDb(db, id) {
  return db.prepare('SELECT baba_admin FROM kullanicilar WHERE id = ?').get(id)?.baba_admin;
}

describe('babaAdminSenkronize (username tabanlı)', () => {
  before(() => helpers.kurulum());
  after(() => helpers.temizlik());

  beforeEach(() => {
    // Her testten önce seed admin dışındaki hesapları temizle
    helpers.db.prepare("DELETE FROM kullanicilar WHERE kullanici_adi != 'admin'").run();
    delete process.env.BABA_ADMIN_KULLANICILAR;
    delete process.env.BABA_ADMIN_EPOSTA;
  });

  it('kurucu ve Kurucu kullanıcı adlarını baba admin yapar', () => {
    const db = helpers.db;
    const kurucuId = ekleKullanici(db, 'kurucu');
    const KurucuId = ekleKullanici(db, 'Kurucu');
    const normalId = ekleKullanici(db, 'ahmet');

    const idler = babaAdminSenkronize(db);

    assert.ok(idler.includes(kurucuId), 'kurucu baba admin olmalı');
    assert.ok(idler.includes(KurucuId), 'Kurucu baba admin olmalı');
    assert.ok(!idler.includes(normalId), 'ahmet baba admin olmamalı');
    assert.equal(babaAdminMiDb(db, kurucuId), 1);
    assert.equal(babaAdminMiDb(db, KurucuId), 1);
    assert.equal(babaAdminMiDb(db, normalId), 0);
  });

  it('baba admin yapılan hesabın admin bayrağını da 1 yapar', () => {
    const db = helpers.db;
    const kurucuId = ekleKullanici(db, 'kurucu', { admin: 0 });
    babaAdminSenkronize(db);
    const k = db.prepare('SELECT admin, baba_admin, ana_admin FROM kullanicilar WHERE id = ?').get(kurucuId);
    assert.equal(k.admin, 1);
    assert.equal(k.baba_admin, 1);
    assert.equal(k.ana_admin, 0, 'baba admin ana_admin olmamalı');
  });

  it('pasif (aktif=0) kurucu hesabını baba admin yapmaz', () => {
    const db = helpers.db;
    const kurucuId = ekleKullanici(db, 'kurucu', { aktif: 0 });
    const idler = babaAdminSenkronize(db);
    assert.ok(!idler.includes(kurucuId));
    assert.equal(babaAdminMiDb(db, kurucuId), 0);
  });

  it('eski baba admin bayrağını sıfırlayıp yeniden hesaplar (idempotent)', () => {
    const db = helpers.db;
    const kurucuId = ekleKullanici(db, 'kurucu');
    babaAdminSenkronize(db);
    // kurucu'u pasifleştir -> tekrar senkronda baba admin düşmeli
    db.prepare('UPDATE kullanicilar SET aktif = 0 WHERE id = ?').run(kurucuId);
    const idler = babaAdminSenkronize(db);
    assert.ok(!idler.includes(kurucuId));
    assert.equal(babaAdminMiDb(db, kurucuId), 0);
  });

  it('BABA_ADMIN_KULLANICILAR env ile override edilebilir', () => {
    const db = helpers.db;
    process.env.BABA_ADMIN_KULLANICILAR = 'kemal, ayse';
    const kurucuId = ekleKullanici(db, 'kurucu');
    const kemalId = ekleKullanici(db, 'kemal');
    const idler = babaAdminSenkronize(db);
    assert.ok(idler.includes(kemalId), 'kemal baba admin olmalı');
    assert.ok(!idler.includes(kurucuId), 'override sonrası kurucu baba admin olmamalı');
  });

  it('geriye uyumluluk: BABA_ADMIN_EPOSTA ile eşleşen aktif hesap baba admin olur', () => {
    const db = helpers.db;
    process.env.BABA_ADMIN_EPOSTA = 'patron@example.com';
    const patronId = ekleKullanici(db, 'patron', { eposta: 'patron@example.com' });
    const idler = babaAdminSenkronize(db);
    assert.ok(idler.includes(patronId), 'e-posta eşleşmesi baba admin yapmalı');
    assert.equal(babaAdminMiDb(db, patronId), 1);
  });

  it('varsayılan baba admin listesi kurucu ve Kurucu içerir', () => {
    const liste = babaAdminKullanicilar();
    assert.ok(liste.includes('kurucu'));
  });
});

describe('ustAdminMi', () => {
  it('ana_admin veya baba_admin için true döner', () => {
    assert.equal(ustAdminMi({ ana_admin: 1 }), true);
    assert.equal(ustAdminMi({ baba_admin: 1 }), true);
    assert.equal(ustAdminMi({ admin: 1 }), false);
    assert.equal(ustAdminMi({}), false);
    assert.equal(ustAdminMi(null), false);
  });
});
