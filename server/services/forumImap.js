// Forum arşivi — günlük belkemiği: grup e-postalarını IMAP ile çeker, thread kurar.
// Grupta "her e-postayı gönder" aboneliği açık özel bir Gmail kutusu varsayar.
// Gmail için "uygulama şifresi" gerekir (normal parola IMAP'te çalışmaz).
//
// GÜVENLİK: app şifresi (cfg.pass) ASLA loglanmaz. Sadece sayaç loglanır.

const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { konuUpsert, mesajUpsert, metaGet, metaSet } = require('../db/forumArsivi');

function basligiNormalize(s) {
  let t = String(s || '');
  let prev;
  do {
    prev = t;
    t = t.replace(/^\s*(re|fwd|fw|yan|ilt)\s*:\s*/i, '');
  } while (t !== prev);
  return t.replace(/^\[[^\]]+\]\s*/, '').trim() || '(başlıksız)';
}

// Thread kökü = references[0] (kök mesaj-id'si). mailparser'da references
// tek mesajda STRING, çoklu mesajda ARRAY döner — ikisini de ele al.
function konuAnahtariUret(p) {
  const refs = p.references
    ? (Array.isArray(p.references) ? p.references : [p.references])
    : [];
  return (refs[0] || p.inReplyTo || p.messageId || '').trim();
}

const MAX_GOVDE = 100 * 1024; // 100 KB düz metin
const MAX_HTML = 500 * 1024; // 500 KB ham HTML — data-URI görselli devasa e-postaları kırp

const kirp = (s, max) => {
  const t = String(s || '');
  return t.length > max ? `${t.slice(0, max)}\n…[kırpıldı]` : t;
};

const stripHtml = (h) =>
  String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Google Groups footer'ını, imzayı ve alıntı bloklarını kırp.
function govdeTemizle(text) {
  if (!text) return '';
  const out = [];
  for (const ln of text.replace(/\r\n/g, '\n').split('\n')) {
    if (/^-- $/.test(ln)) break; // imza ayıracı
    if (/you received this message because|bu iletiyi.*google grup|to unsubscribe from this group/i.test(ln)) break;
    if (/wrote:\s*$/i.test(ln) || /yazdı:\s*$/i.test(ln)) break; // alıntı başlangıcı
    out.push(ln);
  }
  return out.join('\n').replace(/(^>.*$\n?)+/gm, '').trim();
}

async function forumImapSenkron(db, cfg) {
  const { host = 'imap.gmail.com', port = 993, user, pass, mailbox = 'INBOX', listId } = cfg;
  if (!user || !pass) {
    throw new Error('FORUM_GMAIL ve FORUM_GMAIL_APP_SIFRE tanımlı olmalı');
  }

  const client = new ImapFlow({ host, port, secure: true, auth: { user, pass }, logger: false, connectionTimeout: 30000 });
  await client.connect();
  let taranan = 0;
  let eklenen = 0;
  try {
    const mb = await client.mailboxOpen(mailbox);
    const uvKey = `imap_uidvalidity_${mailbox}`;
    const uidKey = `imap_son_uid_${mailbox}`;

    // uidValidity değiştiyse posta kutusu sıfırlanmış → UID'leri baştan oku.
    if (String(mb.uidValidity) !== metaGet(db, uvKey)) {
      metaSet(db, uvKey, mb.uidValidity);
      metaSet(db, uidKey, '0');
    }
    let sonUid = parseInt(metaGet(db, uidKey) || '0', 10);
    let maxUid = sonUid;

    for await (const msg of client.fetch({ uid: `${sonUid + 1}:*` }, { uid: true, source: true })) {
      if (msg.uid <= sonUid) continue; // `N:*` en az 1 satır döndürebilir; güvenlik
      maxUid = Math.max(maxUid, msg.uid);
      taranan++;

      const p = await simpleParser(msg.source);

      // Sadece hedef gruba ait e-postalar (List-Id ile filtrele).
      if (listId) {
        const lid = (p.headers.get('list-id') || '').toString();
        if (!lid.includes(listId)) continue;
      }

      const baslik = basligiNormalize(p.subject);
      const konuId = konuUpsert(db, {
        konuAnahtari: konuAnahtariUret(p) || `uid:${mb.uidValidity}:${msg.uid}`,
        baslik,
        kaynak: 'imap',
      });
      mesajUpsert(db, {
        messageId: p.messageId || `uid:${mb.uidValidity}:${msg.uid}`,
        konuId,
        baslik,
        gonderen: p.from?.value?.[0]?.name || p.from?.text || '',
        gonderenEmail: p.from?.value?.[0]?.address || '',
        tarih: p.date?.getTime?.() || Date.now(),
        govde: kirp(govdeTemizle(p.text || stripHtml(p.html)), MAX_GOVDE),
        govdeHtml: kirp(p.html, MAX_HTML),
        inReplyTo: (p.inReplyTo || '').trim(),
        kaynak: 'imap',
      });
      eklenen++;
    }

    if (maxUid > sonUid) metaSet(db, uidKey, maxUid);
  } finally {
    await client.logout().catch(() => {});
  }
  return { taranan, eklenen };
}

// Mevcut backup.js desenine uygun recursive setTimeout zamanlayıcı (node-cron yok).
function forumSenkronZamanla(db, cfg, saatAraligi = 24) {
  const ms = saatAraligi * 60 * 60 * 1000;
  setTimeout(async () => {
    try {
      const sonuc = await forumImapSenkron(db, cfg);
      console.log(`[forum] IMAP senkron: ${sonuc.taranan} tarandı, ${sonuc.eklenen} eklendi`);
    } catch (err) {
      // app şifresini sızdırmamak için sadece mesaj loglanır
      console.error('[forum] IMAP senkron hatası:', err.message);
    }
    forumSenkronZamanla(db, cfg, saatAraligi);
  }, ms);
}

module.exports = {
  forumImapSenkron,
  forumSenkronZamanla,
  basligiNormalize,
  konuAnahtariUret,
  govdeTemizle,
};
