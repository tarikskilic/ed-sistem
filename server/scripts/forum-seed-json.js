#!/usr/bin/env node
// Forum arşivi — data/forum-elektronik-harp.json dosyasını SQLite'a yükler.
//
// Kullanım (server dizininden):
//   node scripts/forum-seed-json.js
//   node scripts/forum-seed-json.js ../data/forum-elektronik-harp.json
//
// Mevcut message_id varsa mesaj güncellenir (forumArsivi mesajUpsert).

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { db, init } = require('../db/database');
const { konuUpsert, mesajUpsert } = require('../db/forumArsivi');

// Şema hazır olsun (fresh DB'de forum tabloları yoksa oluşturulur).
init();

const VARSAYILAN = path.resolve(__dirname, '..', '..', 'data', 'forum-elektronik-harp.json');

function tarihMs(iso) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : null;
}

function yukle(dosya) {
  const ham = fs.readFileSync(dosya, 'utf8');
  const paket = JSON.parse(ham);
  const kaynak = paket.meta?.kaynak || 'json-seed';
  let konuN = 0;
  let mesajN = 0;

  for (const k of paket.konular || []) {
    const konuId = konuUpsert(db, {
      konuAnahtari: k.konuAnahtari,
      baslik: k.baslik,
      kaynak,
      durum: k.durum || null,
      kategori: k.kategori || null,
    });
    konuN += 1;

    for (const m of k.mesajlar || []) {
      mesajUpsert(db, {
        messageId: m.messageId,
        konuId,
        gonderen: m.gonderen || null,
        gonderenEmail: m.gonderenEmail || null,
        tarih: tarihMs(m.tarih),
        govde: m.govde || '',
        govdeHtml: m.govdeHtml || null,
        inReplyTo: m.inReplyTo || null,
        kaynak: m.kaynak || kaynak,
        baslik: k.baslik,
      });
      mesajN += 1;
    }
  }

  return { konuN, mesajN, meta: paket.meta };
}

function main() {
  const dosya = path.resolve(process.argv[2] || VARSAYILAN);
  if (!fs.existsSync(dosya)) {
    console.error('Dosya bulunamadı:', dosya);
    process.exit(1);
  }
  const sonuc = yukle(dosya);
  console.log('Forum seed tamamlandı.');
  console.log('  Dosya:', dosya);
  console.log('  Konular:', sonuc.konuN);
  console.log('  Mesajlar:', sonuc.mesajN);
  if (sonuc.meta?.grup) console.log('  Grup:', sonuc.meta.grup);
}

main();
