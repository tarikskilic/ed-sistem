const GRUP_ROLLERI = new Set(['lider', 'mentor', 'uye']);

function gecerliGrupRolu(rol) {
  return GRUP_ROLLERI.has(rol);
}

function kullaniciGrupUyeligi(db, kullaniciId, grupId) {
  return db.prepare(`
    SELECT *
    FROM grup_uyelikleri
    WHERE kullanici_id = ? AND grup_id = ?
  `).get(kullaniciId, grupId);
}

function grupYonetebilir(kullanici, grupId, db) {
  if (kullanici.admin) return true;
  const uyelik = kullaniciGrupUyeligi(db, kullanici.id, grupId);
  return uyelik?.grup_rolu === 'lider';
}

function birincilGrupAyarla(db, kullaniciId, grupId) {
  db.prepare('UPDATE grup_uyelikleri SET birincil = 0 WHERE kullanici_id = ?').run(kullaniciId);
  db.prepare(`
    UPDATE grup_uyelikleri SET birincil = 1 WHERE kullanici_id = ? AND grup_id = ?
  `).run(kullaniciId, grupId);
}

function birincilGrupId(db, kullaniciId) {
  const row = db.prepare(`
    SELECT grup_id FROM grup_uyelikleri WHERE kullanici_id = ? AND birincil = 1 LIMIT 1
  `).get(kullaniciId);
  return row?.grup_id ?? null;
}

function grupUyeIdleri(db, grupId) {
  return db.prepare(`
    SELECT kullanici_id as id FROM grup_uyelikleri WHERE grup_id = ?
  `).all(grupId).map((r) => r.id);
}

function liderOlduguGruplar(db, kullaniciId) {
  return db.prepare(`
    SELECT g.id, g.isim, g.renk
    FROM gruplar g
    JOIN grup_uyelikleri gu ON gu.grup_id = g.id
    WHERE gu.kullanici_id = ? AND gu.grup_rolu = 'lider' AND g.aktif = 1
  `).all(kullaniciId);
}

function gorevOlusturabilir(kullanici, grupId, db) {
  if (!grupId) return !!kullanici.admin;
  return grupYonetebilir(kullanici, grupId, db);
}

function duyuruYayinlayabilir(kullanici, grupId, db) {
  if (!grupId) return !!kullanici.admin;
  return grupYonetebilir(kullanici, grupId, db);
}

function grupErisimKontrol(kullanici, grupId, db) {
  if (!grupId) return true;
  if (kullanici.admin) return true;
  return !!kullaniciGrupUyeligi(db, kullanici.id, grupId);
}

function grupLiderMi(db, kullaniciId) {
  const row = db.prepare(`
    SELECT 1 FROM grup_uyelikleri gu
    JOIN gruplar g ON g.id = gu.grup_id
    WHERE gu.kullanici_id = ? AND gu.grup_rolu = 'lider' AND g.aktif = 1
    LIMIT 1
  `).get(kullaniciId);
  return !!row;
}

module.exports = {
  GRUP_ROLLERI,
  gecerliGrupRolu,
  kullaniciGrupUyeligi,
  grupYonetebilir,
  birincilGrupAyarla,
  birincilGrupId,
  grupUyeIdleri,
  liderOlduguGruplar,
  gorevOlusturabilir,
  duyuruYayinlayabilir,
  grupErisimKontrol,
  grupLiderMi,
};
