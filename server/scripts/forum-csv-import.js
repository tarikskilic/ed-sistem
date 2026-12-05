#!/usr/bin/env node
// Forum arşivi — Web Scraper (webscraper.io) CSV dökümünü SQLite'a yükler.
//
// Kullanım (server dizininden):
//   node scripts/forum-csv-import.js <dosya.csv>
//   node scripts/forum-csv-import.js ~/Downloads/groups-...csv
//
// Bu CSV bir Google Groups KONU LİSTESİ dökümüdür (her satır = bir konu).
// Sınırlar: tam mesaj gövdesi yok (yalnızca ~100 karakterlik önizleme),
// e-postalar kısaltılmış (uye@example.com), tarihte yıl yok (örn. "4 Haz").
//
// Kolon eşlemesi (webscraper.io çıktısı):
//   data   (2)  = ilk gönderen e-posta (kısaltılmış)
//   data3  (4)  = konu başlığı
//   data4  (5)  = mesaj önizlemesi (snippet)
//   data5  (6)  = tarih ("4 Haz", "13 Nis")  — yıl yok
//   data6  (7)  = son gönderen e-posta (opsiyonel)
//   data9  (10) = konu başlığı (yedek)
//   data11 (12) = mesaj sayısı (opsiyonel)
//
// İdempotent: konu_anahtari başlık hash'ine bağlıdır; tekrar çalıştırınca çoğaltmaz.
// Başlığı mevcut DB'de (her kaynaktan) zaten bulunan konular ATLANIR.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, init } = require('../db/database');
const { konuUpsert, mesajUpsert } = require('../db/forumArsivi');

init(); // şema hazır olsun

const KAYNAK = 'csv-scraper';

// Türkçe ay kısaltmaları → 0-tabanlı ay
const AYLAR = {
  oca: 0, şub: 1, sub: 1, mar: 2, nis: 3, may: 4, haz: 5,
  tem: 6, ağu: 7, agu: 7, eyl: 8, eki: 9, kas: 10, ara: 11,
};

// "4 Haz" → ms. Yıl yok: export tarihine göre çıkar (gelecekteyse bir yıl geri al).
function tarihMs(ham, bugun = new Date()) {
  const t = String(ham || '').trim().toLowerCase();
  const m = t.match(/^(\d{1,2})\s+([\p{L}]+)$/u);
  if (!m) {
    // "5 Haz 2025" gibi yıllı biçim ya da ISO da denenir
    const d = new Date(ham);
    return Number.isFinite(d.getTime()) ? d.getTime() : null;
  }
  const gun = parseInt(m[1], 10);
  const ay = AYLAR[m[2].slice(0, 3)];
  if (ay === undefined) return null;
  let yil = bugun.getFullYear();
  const aday = new Date(yil, ay, gun);
  // Tarih bugünden sonraysa geçen yıla aittir (örn. Aralık dökümünde "Oca").
  if (aday.getTime() > bugun.getTime() + 24 * 3600 * 1000) yil -= 1;
  return new Date(yil, ay, gun).getTime();
}

// "uye@example.com" → "m.eminka" görünen ad türet.
function gonderenAdi(email) {
  const e = String(email || '').trim();
  if (!e) return '';
  const yerel = e.split('@')[0].replace(/\.\.\.$/, '').replace(/\.+$/, '');
  return yerel || e;
}

function normalizeBaslik(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function parseCSV(t) {
  const rows = [];
  let f = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else {
      if (c === '"') q = true;
      else if (c === ',') { f.push(cur); cur = ''; }
      else if (c === '\n') { f.push(cur); rows.push(f); f = []; cur = ''; }
      else if (c === '\r') { /* atla */ }
      else cur += c;
    }
  }
  if (cur !== '' || f.length) { f.push(cur); rows.push(f); }
  return rows;
}

function yukle(dosya) {
  const raw = fs.readFileSync(dosya, 'utf8').replace(/^﻿/, '');
  const satirlar = parseCSV(raw);
  if (!satirlar.length) return { konuN: 0, atlanan: 0, bos: 0 };

  // Mevcut başlıklar (her kaynaktan) — yakın-tekrarı önlemek için.
  const mevcutSet = new Set(
    db.prepare('SELECT baslik FROM forum_konulari').all()
      .map((k) => normalizeBaslik(k.baslik).toLowerCase()),
  );

  let konuN = 0, atlanan = 0, bos = 0;
  const buOturum = new Set();

  for (const r of satirlar.slice(1)) {
    const baslik = normalizeBaslik(r[4] || r[10]);
    if (!baslik) { bos += 1; continue; }

    const anahtarNorm = baslik.toLowerCase();
    // Mevcut DB'de ya da bu dosyada zaten varsa atla.
    if (mevcutSet.has(anahtarNorm) || buOturum.has(anahtarNorm)) {
      atlanan += 1;
      continue;
    }
    buOturum.add(anahtarNorm);

    const snippet = normalizeBaslik(r[5] || r[8]);
    const email = (r[2] || '').trim();
    const tarih = tarihMs(r[6] || r[9]);

    const hash = crypto.createHash('sha1').update(anahtarNorm).digest('hex').slice(0, 16);
    const konuAnahtari = `csv:${hash}`;

    const konuId = konuUpsert(db, { konuAnahtari, baslik, kaynak: KAYNAK });
    mesajUpsert(db, {
      messageId: `csv:${hash}:0`,
      konuId,
      baslik,
      gonderen: gonderenAdi(email),
      gonderenEmail: email,
      tarih: tarih || Date.now(),
      govde: snippet || baslik,
      govdeHtml: null,
      inReplyTo: null,
      kaynak: KAYNAK,
    });
    konuN += 1;
  }

  return { konuN, atlanan, bos };
}

function main() {
  const dosya = path.resolve(process.argv[2] || '');
  if (!process.argv[2] || !fs.existsSync(dosya)) {
    console.error('Kullanım: node scripts/forum-csv-import.js <dosya.csv>');
    process.exit(1);
  }
  const s = yukle(dosya);
  console.log('Forum CSV import tamamlandı.');
  console.log('  Dosya       :', dosya);
  console.log('  Eklenen konu:', s.konuN);
  console.log('  Atlanan     :', s.atlanan, '(başlık zaten var)');
  console.log('  Boş satır   :', s.bos);
}

main();
