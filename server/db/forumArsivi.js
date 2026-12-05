// Forum arşivi: Google Group konuşmaları — konular + mesajlar + FTS5 arama.
// DİKKAT: "forum_*" isimleri bilinçli — projede "grup_*" çalışma ekipleri için
// kullanılıyor (gruplar/grup_uyelikleri). Bu modül Google Group arşivi içindir.
//
// db = mevcut better-sqlite3 örneği (parametre olarak gelir; route ve script
// aynı şemayı paylaşsın diye).

function forumArsiviKur(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS forum_konulari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      konu_anahtari TEXT UNIQUE NOT NULL,
      baslik TEXT NOT NULL,
      ilk_mesaj_tarihi INTEGER,
      son_mesaj_tarihi INTEGER,
      mesaj_sayisi INTEGER DEFAULT 0,
      kaynak TEXT
    );

    CREATE TABLE IF NOT EXISTS forum_mesajlari (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id TEXT UNIQUE,
      konu_id INTEGER NOT NULL REFERENCES forum_konulari(id),
      gonderen TEXT,
      gonderen_email TEXT,
      tarih INTEGER,
      govde TEXT,
      govde_html TEXT,
      in_reply_to TEXT,
      kaynak TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_forum_mesaj_konu ON forum_mesajlari(konu_id);
    CREATE INDEX IF NOT EXISTS idx_forum_mesaj_tarih ON forum_mesajlari(tarih);

    -- Türkçe için diakritikleri kaldırıyoruz: "sirket" araması "şirket"i bulur
    CREATE VIRTUAL TABLE IF NOT EXISTS forum_mesajlari_fts USING fts5(
      baslik, gonderen, govde,
      tokenize = 'unicode61 remove_diacritics 2'
    );

    CREATE TABLE IF NOT EXISTS forum_meta (anahtar TEXT PRIMARY KEY, deger TEXT);
  `);

  const kolonlar = db.prepare('PRAGMA table_info(forum_konulari)').all().map((k) => k.name);
  if (!kolonlar.includes('durum')) {
    db.exec(`ALTER TABLE forum_konulari ADD COLUMN durum TEXT`);
  }
  if (!kolonlar.includes('kategori')) {
    db.exec(`ALTER TABLE forum_konulari ADD COLUMN kategori TEXT`);
  }
}

const DURUM_SQL = `COALESCE(k.durum,
  CASE WHEN EXISTS (
    SELECT 1 FROM forum_mesajlari m
    WHERE m.konu_id = k.id AND m.in_reply_to IS NOT NULL AND TRIM(m.in_reply_to) <> ''
  ) THEN 'cevapli' ELSE 'acik' END)`;

const metaGet = (db, k) =>
  db.prepare('SELECT deger FROM forum_meta WHERE anahtar = ?').get(k)?.deger ?? null;

const metaSet = (db, k, v) =>
  db.prepare(`INSERT INTO forum_meta (anahtar, deger) VALUES (?, ?)
              ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger`).run(k, String(v));

const BASLIKSIZ = '(başlıksız)';

function konuUpsert(db, { konuAnahtari, baslik, kaynak, durum = null, kategori = null }) {
  const yeni = baslik || BASLIKSIZ;
  // Gerçek başlık placeholder'ı ezsin: mevcut boş/placeholder ise gelen gerçek
  // başlığı al; aksi halde mevcut başlığı koru (gereksiz değişiklik yapma).
  db.prepare(`
    INSERT INTO forum_konulari (konu_anahtari, baslik, kaynak, durum, kategori)
    VALUES (@konuAnahtari, @baslik, @kaynak, @durum, @kategori)
    ON CONFLICT(konu_anahtari) DO UPDATE SET
      baslik = CASE
        WHEN forum_konulari.baslik IS NULL OR forum_konulari.baslik IN ('', @baslIksIz)
          THEN excluded.baslik
        ELSE forum_konulari.baslik
      END,
      durum = COALESCE(excluded.durum, forum_konulari.durum),
      kategori = COALESCE(excluded.kategori, forum_konulari.kategori)
  `).run({ konuAnahtari, baslik: yeni, kaynak, durum, kategori, baslIksIz: BASLIKSIZ });
  return db.prepare('SELECT id FROM forum_konulari WHERE konu_anahtari = ?').get(konuAnahtari).id;
}

function konuSayaclariGuncelle(db, konuId) {
  db.prepare(`UPDATE forum_konulari SET
      mesaj_sayisi = (SELECT COUNT(*) FROM forum_mesajlari WHERE konu_id = @konuId),
      ilk_mesaj_tarihi = (SELECT MIN(tarih) FROM forum_mesajlari WHERE konu_id = @konuId),
      son_mesaj_tarihi = (SELECT MAX(tarih) FROM forum_mesajlari WHERE konu_id = @konuId)
    WHERE id = @konuId`).run({ konuId });
}

function mesajUpsert(db, m) {
  const tx = db.transaction((m) => {
    const mevcut = db.prepare('SELECT id, konu_id FROM forum_mesajlari WHERE message_id = ?').get(m.messageId);
    let id;
    let eskiKonuId = null;
    if (mevcut) {
      id = mevcut.id;
      if (mevcut.konu_id !== m.konuId) eskiKonuId = mevcut.konu_id; // mesaj konu değiştirdi
      db.prepare(`UPDATE forum_mesajlari SET
        konu_id = @konuId, gonderen = @gonderen, gonderen_email = @gonderenEmail,
        tarih = @tarih, govde = @govde, govde_html = @govdeHtml,
        in_reply_to = @inReplyTo, kaynak = @kaynak WHERE id = @id`).run({ ...m, id });
      db.prepare('DELETE FROM forum_mesajlari_fts WHERE rowid = ?').run(id);
    } else {
      const r = db.prepare(`INSERT INTO forum_mesajlari
        (message_id, konu_id, gonderen, gonderen_email, tarih, govde, govde_html, in_reply_to, kaynak)
        VALUES (@messageId, @konuId, @gonderen, @gonderenEmail, @tarih, @govde, @govdeHtml, @inReplyTo, @kaynak)`).run(m);
      id = Number(r.lastInsertRowid);
    }
    db.prepare('INSERT INTO forum_mesajlari_fts(rowid, baslik, gonderen, govde) VALUES (?, ?, ?, ?)')
      .run(id, m.baslik || '', m.gonderen || '', m.govde || '');
    konuSayaclariGuncelle(db, m.konuId);
    // Mesaj konu değiştirdiyse eski konunun sayaçlarını da tazele (bayat kalmasın).
    if (eskiKonuId !== null) konuSayaclariGuncelle(db, eskiKonuId);
    return id;
  });
  return tx(m);
}

// Her kelimeyi tırnakla + önek (*) araması yap. FTS5'in sorgu sözdizimine
// kullanıcı girdisinin sızmasını da engeller (sadece harf/rakam alınır).
function ftsSorguHazirla(s) {
  const t = String(s || '').match(/[\p{L}\p{N}]+/gu);
  if (!t || !t.length) return null;
  return t.map((w) => `"${w}"*`).join(' ');
}

function mesajAra(db, sorgu, { limit = 30, offset = 0 } = {}) {
  const fq = ftsSorguHazirla(sorgu);
  if (!fq) return [];
  return db.prepare(`
    SELECT m.id, m.message_id, m.konu_id, k.baslik, m.gonderen, m.tarih,
           snippet(forum_mesajlari_fts, 2, '[', ']', '…', 14) AS parca,
           bm25(forum_mesajlari_fts) AS skor
    FROM forum_mesajlari_fts f
    JOIN forum_mesajlari m ON m.id = f.rowid
    JOIN forum_konulari  k ON k.id = m.konu_id
    WHERE forum_mesajlari_fts MATCH ?
    ORDER BY skor
    LIMIT ? OFFSET ?
  `).all(fq, limit, offset);
}

function konularListe(db, { limit = 50, offset = 0, durum = null, kategori = null } = {}) {
  let sql = `
    SELECT k.id, k.konu_anahtari, k.baslik, k.ilk_mesaj_tarihi, k.son_mesaj_tarihi,
           k.mesaj_sayisi, k.kaynak, k.durum, k.kategori,
           ${DURUM_SQL} AS durum_goster
    FROM forum_konulari k
    WHERE 1=1`;
  const params = [];
  if (durum) {
    sql += ` AND ${DURUM_SQL} = ?`;
    params.push(durum);
  }
  if (kategori) {
    sql += ' AND k.kategori = ?';
    params.push(kategori);
  }
  sql += ' ORDER BY k.son_mesaj_tarihi DESC NULLS LAST, k.id DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);
  return db.prepare(sql).all(...params);
}

function forumKategoriler(db) {
  return db.prepare(`
    SELECT k.kategori AS kategori, COUNT(*) AS adet
    FROM forum_konulari k
    WHERE k.kategori IS NOT NULL AND TRIM(k.kategori) <> ''
    GROUP BY k.kategori
    ORDER BY adet DESC, k.kategori ASC
  `).all();
}

function konuGetir(db, konuId) {
  return db.prepare('SELECT * FROM forum_konulari WHERE id = ?').get(konuId);
}

// Sunucu tarafı konservatif HTML sanitize: tehlikeli etiket/öznitelikleri kırpar.
// <script>/<iframe>/<object>/<embed>/<style> blokları, on* event handler'ları ve
// javascript:/data:/vbscript: URL şemaları kaldırılır. Depolanmış XSS riskini azaltır.
function htmlSanitize(html) {
  if (!html || typeof html !== 'string') return html;
  return html
    // tehlikeli element blokları (içerikleriyle birlikte)
    .replace(/<\s*(script|iframe|object|embed|style|noscript|template|link|meta|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    // kendi kendine kapanan / kapanışsız tehlikeli etiketler
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base)\b[^>]*\/?>/gi, '')
    // on* event handler öznitelikleri (tırnaklı veya tırnaksız)
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    // tehlikeli URL şemaları
    .replace(/(href|src|action|formaction)\s*=\s*"(?:\s|&#\w+;?)*(?:javascript|data|vbscript):[^"]*"/gi, '$1="#"')
    .replace(/(href|src|action|formaction)\s*=\s*'(?:\s|&#\w+;?)*(?:javascript|data|vbscript):[^']*'/gi, "$1='#'")
    .replace(/(href|src|action|formaction)\s*=\s*(?:javascript|data|vbscript):[^\s>]*/gi, '$1="#"');
}

// NOT: govde_html ham e-posta HTML'idir; sunucu tarafında htmlSanitize ile
// temizlenir. Yine de frontend render ederken ek önlem (örn. DOMPurify) önerilir.
// Düz metin gösterimi için 'govde' kullanın.
function konuMesajlari(db, konuId) {
  const mesajlar = db.prepare(`
    SELECT id, message_id, gonderen, gonderen_email, tarih, govde, govde_html, in_reply_to, kaynak
    FROM forum_mesajlari
    WHERE konu_id = ?
    ORDER BY tarih ASC, id ASC
  `).all(konuId);
  return mesajlar.map((m) => ({ ...m, govde_html: htmlSanitize(m.govde_html) }));
}

module.exports = {
  forumArsiviKur,
  metaGet,
  metaSet,
  konuUpsert,
  mesajUpsert,
  ftsSorguHazirla,
  mesajAra,
  konularListe,
  forumKategoriler,
  konuGetir,
  konuMesajlari,
};
