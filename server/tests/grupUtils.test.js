const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const {
  gecerliGrupRolu,
  grupYonetebilir,
  grupErisimKontrol,
  grupLiderMi,
  gorevOlusturabilir,
  duyuruYayinlayabilir,
  birincilGrupAyarla,
  birincilGrupId,
} = require('../utils/grupUtils');

// Test yardımcıları --------------------------------------------------------

let sayac = 0;

function kullaniciOlustur(admin = 0) {
  sayac += 1;
  return h.kullaniciEkle({
    isim: `Kullanici ${sayac}`,
    kullanici_adi: `gu_kullanici_${sayac}`,
    sifre: 'gizli1234',
    admin,
  });
}

function grupOlustur(isim, { aktif = 1 } = {}) {
  return h.db
    .prepare('INSERT INTO gruplar (isim, aktif) VALUES (?, ?)')
    .run(isim, aktif).lastInsertRowid;
}

function uyelikEkle(grupId, kullaniciId, grupRolu = 'uye') {
  return h.db
    .prepare(
      'INSERT INTO grup_uyelikleri (grup_id, kullanici_id, grup_rolu) VALUES (?, ?, ?)'
    )
    .run(grupId, kullaniciId, grupRolu).lastInsertRowid;
}

before(() => h.kurulum());
after(() => h.temizlik());

beforeEach(() => {
  // Seed verisini koru, test verilerini temizle (önce çocuk tablo).
  h.db.prepare('DELETE FROM grup_uyelikleri').run();
  h.db.prepare("DELETE FROM gruplar WHERE isim != 'Genel Ekip'").run();
  h.db.prepare("DELETE FROM kullanicilar WHERE kullanici_adi != 'admin'").run();
});

// 1. gecerliGrupRolu --------------------------------------------------------

describe('gecerliGrupRolu (geçerli grup rolü kontrolü)', () => {
  it("'lider', 'mentor', 'uye' için true döner", () => {
    // Arrange + Act + Assert
    assert.equal(gecerliGrupRolu('lider'), true);
    assert.equal(gecerliGrupRolu('mentor'), true);
    assert.equal(gecerliGrupRolu('uye'), true);
  });

  it("geçersiz roller ('patron', boş string) için false döner", () => {
    // Arrange + Act + Assert
    assert.equal(gecerliGrupRolu('patron'), false);
    assert.equal(gecerliGrupRolu(''), false);
  });
});

// 2. grupErisimKontrol ------------------------------------------------------

describe('grupErisimKontrol (gruba erişim yetkisi)', () => {
  it('grupId yoksa (null) herkese true döner', () => {
    // Arrange
    const kullaniciId = kullaniciOlustur(0);
    // Act
    const sonuc = grupErisimKontrol({ id: kullaniciId, admin: 0 }, null, h.db);
    // Assert
    assert.equal(sonuc, true);
  });

  it('admin kullanıcı için true döner', () => {
    // Arrange
    const grupId = grupOlustur('Erisim Grubu');
    const adminId = kullaniciOlustur(1);
    // Act
    const sonuc = grupErisimKontrol({ id: adminId, admin: 1 }, grupId, h.db);
    // Assert
    assert.equal(sonuc, true);
  });

  it('gruba üye olan kullanıcı için true döner', () => {
    // Arrange
    const grupId = grupOlustur('Erisim Grubu');
    const kullaniciId = kullaniciOlustur(0);
    uyelikEkle(grupId, kullaniciId, 'uye');
    // Act
    const sonuc = grupErisimKontrol({ id: kullaniciId, admin: 0 }, grupId, h.db);
    // Assert
    assert.equal(sonuc, true);
  });

  it('üye olmayan kullanıcı için false döner', () => {
    // Arrange
    const grupId = grupOlustur('Erisim Grubu');
    const kullaniciId = kullaniciOlustur(0);
    // Act
    const sonuc = grupErisimKontrol({ id: kullaniciId, admin: 0 }, grupId, h.db);
    // Assert
    assert.equal(sonuc, false);
  });
});

// 3. grupYonetebilir --------------------------------------------------------

describe('grupYonetebilir (grup yönetim yetkisi)', () => {
  it('admin kullanıcı için true döner', () => {
    // Arrange
    const grupId = grupOlustur('Yonetim Grubu');
    const adminId = kullaniciOlustur(1);
    // Act
    const sonuc = grupYonetebilir({ id: adminId, admin: 1 }, grupId, h.db);
    // Assert
    assert.equal(sonuc, true);
  });

  it("grup_rolu='lider' olan kullanıcı için true döner", () => {
    // Arrange
    const grupId = grupOlustur('Yonetim Grubu');
    const liderId = kullaniciOlustur(0);
    uyelikEkle(grupId, liderId, 'lider');
    // Act
    const sonuc = grupYonetebilir({ id: liderId, admin: 0 }, grupId, h.db);
    // Assert
    assert.equal(sonuc, true);
  });

  it("'uye' ve 'mentor' rolündeki kullanıcılar için false döner", () => {
    // Arrange
    const grupId = grupOlustur('Yonetim Grubu');
    const uyeId = kullaniciOlustur(0);
    const mentorId = kullaniciOlustur(0);
    uyelikEkle(grupId, uyeId, 'uye');
    uyelikEkle(grupId, mentorId, 'mentor');
    // Act + Assert
    assert.equal(grupYonetebilir({ id: uyeId, admin: 0 }, grupId, h.db), false);
    assert.equal(grupYonetebilir({ id: mentorId, admin: 0 }, grupId, h.db), false);
  });

  it('üye olmayan kullanıcı için false döner', () => {
    // Arrange
    const grupId = grupOlustur('Yonetim Grubu');
    const yabanciId = kullaniciOlustur(0);
    // Act
    const sonuc = grupYonetebilir({ id: yabanciId, admin: 0 }, grupId, h.db);
    // Assert
    assert.equal(sonuc, false);
  });
});

// 4. grupLiderMi ------------------------------------------------------------

describe('grupLiderMi (herhangi bir aktif grupta liderlik)', () => {
  it('aktif grupta lider olan kullanıcı için true döner', () => {
    // Arrange
    const grupId = grupOlustur('Aktif Grup', { aktif: 1 });
    const liderId = kullaniciOlustur(0);
    uyelikEkle(grupId, liderId, 'lider');
    // Act
    const sonuc = grupLiderMi(h.db, liderId);
    // Assert
    assert.equal(sonuc, true);
  });

  it('lider olmayan (uye) kullanıcı için false döner', () => {
    // Arrange
    const grupId = grupOlustur('Aktif Grup', { aktif: 1 });
    const uyeId = kullaniciOlustur(0);
    uyelikEkle(grupId, uyeId, 'uye');
    // Act
    const sonuc = grupLiderMi(h.db, uyeId);
    // Assert
    assert.equal(sonuc, false);
  });

  it('pasif grupta (aktif=0) lider olsa bile false döner', () => {
    // Arrange
    const grupId = grupOlustur('Pasif Grup', { aktif: 0 });
    const liderId = kullaniciOlustur(0);
    uyelikEkle(grupId, liderId, 'lider');
    // Act
    const sonuc = grupLiderMi(h.db, liderId);
    // Assert
    assert.equal(sonuc, false);
  });
});

// 5. gorevOlusturabilir & duyuruYayinlayabilir ------------------------------

describe('gorevOlusturabilir (görev oluşturma yetkisi)', () => {
  it('grupId yoksa sadece admin true, non-admin false döner', () => {
    // Arrange
    const adminId = kullaniciOlustur(1);
    const uyeId = kullaniciOlustur(0);
    // Act + Assert
    assert.equal(gorevOlusturabilir({ id: adminId, admin: 1 }, null, h.db), true);
    assert.equal(gorevOlusturabilir({ id: uyeId, admin: 0 }, null, h.db), false);
  });

  it('grupId varsa grupYonetebilir mantığını uygular (lider true, uye false)', () => {
    // Arrange
    const grupId = grupOlustur('Gorev Grubu');
    const liderId = kullaniciOlustur(0);
    const uyeId = kullaniciOlustur(0);
    uyelikEkle(grupId, liderId, 'lider');
    uyelikEkle(grupId, uyeId, 'uye');
    // Act + Assert
    assert.equal(gorevOlusturabilir({ id: liderId, admin: 0 }, grupId, h.db), true);
    assert.equal(gorevOlusturabilir({ id: uyeId, admin: 0 }, grupId, h.db), false);
  });
});

describe('duyuruYayinlayabilir (duyuru yayınlama yetkisi)', () => {
  it('grupId yoksa sadece admin true, non-admin false döner', () => {
    // Arrange
    const adminId = kullaniciOlustur(1);
    const uyeId = kullaniciOlustur(0);
    // Act + Assert
    assert.equal(duyuruYayinlayabilir({ id: adminId, admin: 1 }, null, h.db), true);
    assert.equal(duyuruYayinlayabilir({ id: uyeId, admin: 0 }, null, h.db), false);
  });

  it('grupId varsa grupYonetebilir mantığını uygular (lider true, uye false)', () => {
    // Arrange
    const grupId = grupOlustur('Duyuru Grubu');
    const liderId = kullaniciOlustur(0);
    const uyeId = kullaniciOlustur(0);
    uyelikEkle(grupId, liderId, 'lider');
    uyelikEkle(grupId, uyeId, 'uye');
    // Act + Assert
    assert.equal(duyuruYayinlayabilir({ id: liderId, admin: 0 }, grupId, h.db), true);
    assert.equal(duyuruYayinlayabilir({ id: uyeId, admin: 0 }, grupId, h.db), false);
  });
});

// 6. birincilGrupAyarla + birincilGrupId ------------------------------------

describe('birincilGrupAyarla + birincilGrupId (birincil grup yönetimi)', () => {
  it('birincil ayarlanan grup birincilGrupId tarafından doğru döner', () => {
    // Arrange
    const grupA = grupOlustur('Grup A');
    const grupB = grupOlustur('Grup B');
    const kullaniciId = kullaniciOlustur(0);
    uyelikEkle(grupA, kullaniciId, 'uye');
    uyelikEkle(grupB, kullaniciId, 'uye');
    // Act
    birincilGrupAyarla(h.db, kullaniciId, grupA);
    // Assert
    assert.equal(birincilGrupId(h.db, kullaniciId), grupA);
  });

  it('başka grup birincil yapılınca eski birincil sıfırlanır', () => {
    // Arrange
    const grupA = grupOlustur('Grup A');
    const grupB = grupOlustur('Grup B');
    const kullaniciId = kullaniciOlustur(0);
    uyelikEkle(grupA, kullaniciId, 'uye');
    uyelikEkle(grupB, kullaniciId, 'uye');
    birincilGrupAyarla(h.db, kullaniciId, grupA);
    // Act
    birincilGrupAyarla(h.db, kullaniciId, grupB);
    // Assert
    assert.equal(birincilGrupId(h.db, kullaniciId), grupB);
    const birincilSayisi = h.db
      .prepare('SELECT COUNT(*) AS n FROM grup_uyelikleri WHERE kullanici_id = ? AND birincil = 1')
      .get(kullaniciId).n;
    assert.equal(birincilSayisi, 1, 'yalnızca bir birincil üyelik kalmalı');
    const eskiBirincil = h.db
      .prepare('SELECT birincil FROM grup_uyelikleri WHERE kullanici_id = ? AND grup_id = ?')
      .get(kullaniciId, grupA).birincil;
    assert.equal(eskiBirincil, 0, 'eski birincil grup sıfırlanmalı');
  });

  it('hiç birincil yoksa birincilGrupId null döner', () => {
    // Arrange
    const grupA = grupOlustur('Grup A');
    const kullaniciId = kullaniciOlustur(0);
    uyelikEkle(grupA, kullaniciId, 'uye');
    // Act
    const sonuc = birincilGrupId(h.db, kullaniciId);
    // Assert
    assert.equal(sonuc, null);
  });
});
