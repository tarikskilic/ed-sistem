#!/usr/bin/env node
// Forum arşivi — tek seferlik backlog çekici (Google Group eski konuları).
//
// Kullanım:
//   node scripts/forum-backlog.js login        # tarayıcı açar, elle Google girişi yap
//   node scripts/forum-backlog.js cek [maxKonu] # girişli profille konuları çeker
//
// GÜVENLİK: oturum çerezleri .playwright-forum-profil/ içinde tutulur.
// Bu dizin .gitignore'da — ASLA commit edilmez. Prod'da dosya izinleri kısıtlı olsun.
//
// NOT: Groups SPA'sı sık değiştiği için mesaj selektörleri canlı sayfaya bakılarak
// oturtulmalıdır (aşağıda ⚠️ işaretli yerler). İskelet çalışır haldedir.

const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');
const { db } = require('../db/database');
const { konuUpsert, mesajUpsert } = require('../db/forumArsivi');

const PROFIL = path.resolve(__dirname, '..', '..', '.playwright-forum-profil');
const GRUP_URL =
  process.env.FORUM_GRUP_URL || 'https://groups.google.com/g/2026-elektronk-harp-yarimasi';

// SSRF/yanlış-yapılandırma koruması: yalnızca Google Groups'a gidilir.
function grupUrlDogrula() {
  const u = new URL(GRUP_URL);
  if (u.protocol !== 'https:' || u.hostname !== 'groups.google.com') {
    throw new Error(`FORUM_GRUP_URL reddedildi (sadece https://groups.google.com): ${GRUP_URL}`);
  }
  return GRUP_URL;
}

// Oturum çerezleri dizinini sadece sahibe okunur yap (0700).
function profiliKilitle() {
  try {
    fs.mkdirSync(PROFIL, { recursive: true });
    fs.chmodSync(PROFIL, 0o700);
  } catch (e) {
    console.warn('Profil dizini izinleri ayarlanamadı:', e.message);
  }
}

// Bir kez çalıştır: tarayıcı açılır, Google ile giriş yap, grubu gör, pencereyi kapat.
async function girisYap() {
  const url = grupUrlDogrula();
  profiliKilitle();
  const ctx = await chromium.launchPersistentContext(PROFIL, { headless: false });
  try {
    const page = await ctx.newPage();
    await page.goto(url);
    console.log('Giriş yap ve grubu gör. Bittiğinde pencereyi kapat (5 dk süre).');
    await new Promise((r) => setTimeout(r, 5 * 60 * 1000));
  } finally {
    await ctx.close();
  }
}

async function backloguCek(maxKonu = Infinity) {
  const url = grupUrlDogrula();
  profiliKilitle();
  const ctx = await chromium.launchPersistentContext(PROFIL, { headless: true });
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });

    // Sonsuz kaydırma ile konu linklerini topla.
    const linkler = new Set();
    let oncekiBoyut = -1;
    while (linkler.size !== oncekiBoyut) {
      oncekiBoyut = linkler.size;
      for (const href of await page.$$eval('a[href*="/c/"]', (as) => as.map((a) => a.href))) {
        linkler.add(href);
      }
      await page.mouse.wheel(0, 4000);
      await page.waitForTimeout(1500);
    }
    console.log(`${linkler.size} konu linki bulundu.`);

    let n = 0;
    for (const link of linkler) {
      if (n++ >= maxKonu) break;
      try {
        await konuyuCek(page, link);
      } catch (e) {
        console.error('konu hata:', link, e.message);
      }
      await page.waitForTimeout(1200); // nazik ol, hız sınırı
    }
    console.log(`Backlog çekimi bitti: ${Math.min(n, linkler.size)} konu işlendi.`);
  } finally {
    await ctx.close();
  }
}

async function konuyuCek(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  const baslik = (await page.title()).replace(/\s*-\s*Google Groups.*$/, '').trim();
  const konuId = konuUpsert(db, { konuAnahtari: url, baslik, kaynak: 'scraper' });

  // ⚠️ SELEKTÖRLER CANLI SAYFAYA GÖRE GÜNCELLENECEK (gonderen/tarih çıkarımı dahil)
  const mesajlar = await page.$$eval('[data-message-id], div[role="listitem"]', (els) =>
    els
      .map((el) => ({ mid: el.getAttribute('data-message-id') || '', metin: el.innerText || '' }))
      .filter((m) => m.metin.trim().length > 0),
  );

  let i = 0;
  for (const m of mesajlar) {
    mesajUpsert(db, {
      messageId: m.mid || `${url}#${i++}`,
      konuId,
      baslik,
      gonderen: '',
      gonderenEmail: '',
      tarih: Date.now(),
      govde: m.metin.trim(),
      govdeHtml: '',
      inReplyTo: '',
      kaynak: 'scraper',
    });
  }
}

async function main() {
  const komut = process.argv[2];
  if (komut === 'login') {
    await girisYap();
  } else if (komut === 'cek') {
    const ham = parseInt(process.argv[3], 10);
    const maxKonu = Number.isInteger(ham) && ham > 0 ? ham : Infinity;
    await backloguCek(maxKonu);
  } else {
    console.log('Kullanım: node scripts/forum-backlog.js login | cek [maxKonu]');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('Hata:', e.message);
  process.exit(1);
});
