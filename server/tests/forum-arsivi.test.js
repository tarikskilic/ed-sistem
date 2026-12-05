const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');

const {
  forumArsiviKur,
  konuUpsert,
  mesajUpsert,
  ftsSorguHazirla,
  mesajAra,
  konularListe,
  konuMesajlari,
} = require('../db/forumArsivi');
const { konuAnahtariUret, basligiNormalize, govdeTemizle } = require('../services/forumImap');

let db;

beforeEach(() => {
  db = new Database(':memory:');
  forumArsiviKur(db);
});

afterEach(() => {
  db.close();
});

function ekle(db, { mid, konuAnahtari, baslik, govde, gonderen = 'Ali', tarih = 1000, kaynak = 'imap' }) {
  const konuId = konuUpsert(db, { konuAnahtari, baslik, kaynak });
  mesajUpsert(db, {
    messageId: mid,
    konuId,
    baslik,
    gonderen,
    gonderenEmail: 'ali@example.com',
    tarih,
    govde,
    govdeHtml: '',
    inReplyTo: '',
    kaynak,
  });
  return konuId;
}

describe('forumArsivi şema + upsert', () => {
  it('konu ve mesaj ekler, mesaj_sayisi günceller', () => {
    const konuId = ekle(db, { mid: '<m1>', konuAnahtari: 'k1', baslik: 'SDR sorusu', govde: 'merhaba dünya' });
    const konu = db.prepare('SELECT * FROM forum_konulari WHERE id = ?').get(konuId);
    assert.equal(konu.mesaj_sayisi, 1);
    assert.equal(konu.ilk_mesaj_tarihi, 1000);
    assert.equal(konuMesajlari(db, konuId).length, 1);
  });

  it('konuUpsert: (başlıksız) placeholder gerçek başlıkla düzeltilir, gerçek başlık ezilmez', () => {
    const id = konuUpsert(db, { konuAnahtari: 'k1', baslik: '', kaynak: 'scraper' });
    assert.equal(db.prepare('SELECT baslik FROM forum_konulari WHERE id = ?').get(id).baslik, '(başlıksız)');
    // IMAP gerçek başlığı getirince placeholder düzelir
    konuUpsert(db, { konuAnahtari: 'k1', baslik: 'Gerçek Başlık', kaynak: 'imap' });
    assert.equal(db.prepare('SELECT baslik FROM forum_konulari WHERE id = ?').get(id).baslik, 'Gerçek Başlık');
    // Sonradan boş gelirse gerçek başlık korunur
    konuUpsert(db, { konuAnahtari: 'k1', baslik: '', kaynak: 'scraper' });
    assert.equal(db.prepare('SELECT baslik FROM forum_konulari WHERE id = ?').get(id).baslik, 'Gerçek Başlık');
  });

  it('aynı message_id iki kez gelse tek satır kalır, konu_id güncellenir', () => {
    const konuA = ekle(db, { mid: '<dup>', konuAnahtari: 'kA', baslik: 'Backlog', govde: 'ilk', kaynak: 'scraper', tarih: 100 });
    const konuB = ekle(db, { mid: '<dup>', konuAnahtari: 'kB', baslik: 'IMAP', govde: 'guncel', kaynak: 'imap', tarih: 200 });
    assert.notEqual(konuA, konuB);

    // message_id UNIQUE → tam olarak 1 satır
    const satirlar = db.prepare('SELECT * FROM forum_mesajlari WHERE message_id = ?').all('<dup>');
    assert.equal(satirlar.length, 1, 'aynı message_id iki konuya bölünmemeli');
    assert.equal(satirlar[0].konu_id, konuB, 'son gelen kazanır (konu_id güncellenir)');

    // FTS de tek satır olmalı (eski satır silinip yenisi yazılır)
    const ftsSayi = db.prepare("SELECT COUNT(*) c FROM forum_mesajlari_fts WHERE govde MATCH 'guncel'").get().c;
    assert.equal(ftsSayi, 1);
    const eskiFts = db.prepare("SELECT COUNT(*) c FROM forum_mesajlari_fts WHERE govde MATCH 'ilk'").get().c;
    assert.equal(eskiFts, 0, 'eski FTS içeriği temizlenmeli');

    // eski konunun mesaj_sayisi 0'a düşmeli
    assert.equal(db.prepare('SELECT mesaj_sayisi FROM forum_konulari WHERE id = ?').get(konuA).mesaj_sayisi, 0);
    assert.equal(db.prepare('SELECT mesaj_sayisi FROM forum_konulari WHERE id = ?').get(konuB).mesaj_sayisi, 1);
  });
});

describe('konularListe filtre', () => {
  it('durum ve kategori filtreler', () => {
    ekle(db, {
      mid: '<m-acik>',
      konuAnahtari: 'acik-k',
      baslik: 'Açık soru',
      govde: 'soru',
      kaynak: 'seed',
    });
    konuUpsert(db, { konuAnahtari: 'acik-k', baslik: 'Açık soru', kaynak: 'seed', durum: 'acik', kategori: 'teknik' });

    const kid2 = konuUpsert(db, {
      konuAnahtari: 'cevap-k',
      baslik: 'Cevaplı',
      kaynak: 'seed',
      durum: 'cevapli',
      kategori: 'ktr',
    });
    mesajUpsert(db, {
      messageId: '<m-soru>',
      konuId: kid2,
      baslik: 'Cevaplı',
      gonderen: 'Ali',
      gonderenEmail: 'a@t.com',
      tarih: 2000,
      govde: 'soru',
      govdeHtml: '',
      inReplyTo: '',
      kaynak: 'seed',
    });
    mesajUpsert(db, {
      messageId: '<m-cevap>',
      konuId: kid2,
      baslik: 'Cevaplı',
      gonderen: 'Org',
      gonderenEmail: 'o@t.com',
      tarih: 3000,
      govde: 'cevap',
      govdeHtml: '',
      inReplyTo: '<m-soru>',
      kaynak: 'seed',
    });

    assert.equal(konularListe(db, { durum: 'acik' }).length, 1);
    assert.equal(konularListe(db, { durum: 'cevapli' }).length, 1);
    assert.equal(konularListe(db, { kategori: 'teknik' }).length, 1);
  });
});

describe('FTS5 arama', () => {
  it('prefix araması yapar', () => {
    ekle(db, { mid: '<m1>', konuAnahtari: 'k1', baslik: 'Anten', govde: 'frekans tarama yöntemi' });
    const sonuc = mesajAra(db, 'frek');
    assert.equal(sonuc.length, 1);
    assert.match(sonuc[0].parca, /\[/); // snippet vurgusu
  });

  it('Türkçe diakritikleri yok sayar: "sirket" → "şirket"i bulur', () => {
    ekle(db, { mid: '<m1>', konuAnahtari: 'k1', baslik: 'Tedarik', govde: 'şirket başvuru süreci' });
    assert.equal(mesajAra(db, 'sirket').length, 1);
    assert.equal(mesajAra(db, 'basvuru').length, 1);
  });

  it('bm25 ASC: daha alakalı sonuç başta (skor artan)', () => {
    ekle(db, { mid: '<az>', konuAnahtari: 'k1', baslik: 'X', govde: 'radar bir kez geçer burada' });
    ekle(db, { mid: '<cok>', konuAnahtari: 'k2', baslik: 'X', govde: 'radar radar radar yoğun' });
    const sonuc = mesajAra(db, 'radar');
    assert.equal(sonuc.length, 2);
    assert.ok(sonuc[0].skor <= sonuc[1].skor, 'skor artan sıralı olmalı');
    assert.equal(sonuc[0].message_id, '<cok>', 'daha alakalı (yoğun) sonuç başta');
  });

  it('boş/anlamsız sorgu boş döner', () => {
    ekle(db, { mid: '<m1>', konuAnahtari: 'k1', baslik: 'X', govde: 'içerik' });
    assert.deepEqual(mesajAra(db, '   '), []);
    assert.equal(ftsSorguHazirla('!!!'), null);
  });

  it('konularListe son mesaja göre sıralar', () => {
    ekle(db, { mid: '<m1>', konuAnahtari: 'eski', baslik: 'Eski', govde: 'a', tarih: 100 });
    ekle(db, { mid: '<m2>', konuAnahtari: 'yeni', baslik: 'Yeni', govde: 'b', tarih: 999 });
    const liste = konularListe(db, {});
    assert.equal(liste[0].baslik, 'Yeni');
  });
});

describe('forumImap saf yardımcılar', () => {
  it('konuAnahtariUret: references string DE array DE olabilir', () => {
    assert.equal(konuAnahtariUret({ references: '<root>' }), '<root>');
    assert.equal(konuAnahtariUret({ references: ['<root>', '<r2>'] }), '<root>');
    assert.equal(konuAnahtariUret({ inReplyTo: '<reply>', messageId: '<self>' }), '<reply>');
    assert.equal(konuAnahtariUret({ messageId: '<self>' }), '<self>');
  });

  it('basligiNormalize Re:/Fwd:/[etiket] kırpar', () => {
    assert.equal(basligiNormalize('Re: Re: [EH] Anten sorusu'), 'Anten sorusu');
    assert.equal(basligiNormalize('Yan: Test'), 'Test');
    assert.equal(basligiNormalize(''), '(başlıksız)');
  });

  it('govdeTemizle imza ve Groups footer kırpar', () => {
    const ham = 'Asıl mesaj burada.\n-- \nİmza\nYou received this message because you are subscribed';
    assert.equal(govdeTemizle(ham), 'Asıl mesaj burada.');
  });
});
