const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'ed_sistem.db');
const BACKUP_DIR = process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups');
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');
const MAX_BACKUPS = parseInt(process.env.BACKUP_MAX_COUNT || '7', 10);

function checkpointIfOpen() {
  try {
    const { db } = require('./database');
    if (db) db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {}
}

function writeText(buffer, offset, length, value) {
  buffer.write(String(value || '').slice(0, length), offset, length, 'utf8');
}

function writeOctal(buffer, offset, length, value) {
  const text = Math.max(0, Number(value) || 0).toString(8).padStart(length - 1, '0');
  writeText(buffer, offset, length, `${text.slice(-(length - 1))}\0`);
}

function splitTarName(fileName) {
  const clean = fileName.replace(/\\/g, '/').replace(/^\/+/, '');
  if (Buffer.byteLength(clean) <= 100) return { name: clean, prefix: '' };

  const parts = clean.split('/');
  let name = parts.pop() || '';
  let prefix = parts.join('/');

  while (Buffer.byteLength(name) > 100 && prefix) {
    const prefixParts = prefix.split('/');
    name = `${prefixParts.pop()}/${name}`;
    prefix = prefixParts.join('/');
  }

  if (Buffer.byteLength(name) > 100 || Buffer.byteLength(prefix) > 155) {
    throw new Error(`Yedek yolu cok uzun: ${clean}`);
  }

  return { name, prefix };
}

function tarHeader({ name: fileName, size = 0, mtime = new Date(), type = '0', mode = 0o644 }) {
  const header = Buffer.alloc(512, 0);
  const { name, prefix } = splitTarName(fileName);

  writeText(header, 0, 100, name);
  writeOctal(header, 100, 8, mode);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, size);
  writeOctal(header, 136, 12, Math.floor(new Date(mtime).getTime() / 1000));
  header.fill(0x20, 148, 156);
  writeText(header, 156, 1, type);
  writeText(header, 257, 6, 'ustar');
  writeText(header, 263, 2, '00');
  writeText(header, 265, 32, 'ed-sistem');
  writeText(header, 297, 32, 'ed-sistem');
  writeText(header, 345, 155, prefix);

  let checksum = 0;
  for (const byte of header) checksum += byte;
  writeText(header, 148, 8, `${checksum.toString(8).padStart(6, '0')}\0 `);

  return header;
}

function padding(buffer) {
  const remainder = buffer.length % 512;
  return remainder === 0 ? Buffer.alloc(0) : Buffer.alloc(512 - remainder, 0);
}

function readTarOctal(buf) {
  const text = buf.toString('utf8').replace(/\0.*$/, '').trim();
  return text ? parseInt(text, 8) : 0;
}

/** ustar tar buffer'ını ayrıştırır. createFullBackup ile uyumlu. */
function extractTar(buffer) {
  const entries = [];
  let offset = 0;

  while (offset + 512 <= buffer.length) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break; // arşiv sonu

    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const size = readTarOctal(header.subarray(124, 136));
    const type = String.fromCharCode(header[156] || 0);
    const fullName = prefix ? `${prefix}/${name}` : name;

    offset += 512;

    if (type === '5') {
      entries.push({ name: fullName, type: 'dir' });
    } else {
      const content = Buffer.from(buffer.subarray(offset, offset + size));
      entries.push({ name: fullName, type: 'file', content });
    }

    offset += Math.ceil(size / 512) * 512;
  }

  return entries;
}

/** .tar.gz tam yedeği geri yükler: veritabanı + uploads. */
function tarGzGeriYukle(kaynak, dbPath) {
  let entries;
  try {
    entries = extractTar(zlib.gunzipSync(fs.readFileSync(kaynak)));
  } catch (err) {
    return { ok: false, hata: `Yedek okunamadi: ${err.message}` };
  }

  const dbEntry = entries.find(
    (e) => e.type === 'file' && (e.name === 'ed_sistem.db' || e.name.endsWith('/ed_sistem.db'))
  );
  if (!dbEntry) {
    return { ok: false, hata: 'Yedek icinde veritabani bulunamadi' };
  }

  let onYedek = null;
  if (fs.existsSync(dbPath)) {
    onYedek = `${dbPath}.pre-restore-${Date.now()}.bak`;
    fs.copyFileSync(dbPath, onYedek);
  }

  fs.writeFileSync(dbPath, dbEntry.content);
  for (const ext of ['-wal', '-shm']) {
    const extra = dbPath + ext;
    if (fs.existsSync(extra)) fs.unlinkSync(extra);
  }

  // uploads geri yükle (best-effort, path traversal korumalı)
  const uploadsKok = path.resolve(UPLOADS_DIR);
  for (const entry of entries) {
    if (entry.type !== 'file' || !entry.name.startsWith('uploads/')) continue;
    const rel = entry.name.slice('uploads/'.length);
    if (!rel) continue;
    const hedef = path.resolve(path.join(UPLOADS_DIR, rel));
    if (hedef !== uploadsKok && !hedef.startsWith(uploadsKok + path.sep)) continue;
    try {
      fs.mkdirSync(path.dirname(hedef), { recursive: true });
      fs.writeFileSync(hedef, entry.content);
    } catch {}
  }

  return { ok: true, dosya: dbPath, on_yedek: onYedek };
}

function uploadEntries() {
  if (!fs.existsSync(UPLOADS_DIR)) return [];

  const entries = [{ type: 'dir', source: UPLOADS_DIR, name: 'uploads/' }];

  function walk(sourceDir, relativeDir) {
    for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
      const source = path.join(sourceDir, entry.name);
      const tarName = path.posix.join('uploads', relativeDir, entry.name);

      if (entry.isDirectory()) {
        entries.push({ type: 'dir', source, name: `${tarName}/` });
        walk(source, path.posix.join(relativeDir, entry.name));
      } else if (entry.isFile()) {
        entries.push({ type: 'file', source, name: tarName });
      }
    }
  }

  walk(UPLOADS_DIR, '');
  return entries;
}

function createFullBackup(targetFile) {
  const chunks = [];
  const dbStat = fs.statSync(DB_PATH);
  const dbContent = fs.readFileSync(DB_PATH);

  chunks.push(tarHeader({ name: 'ed_sistem.db', size: dbContent.length, mtime: dbStat.mtime }));
  chunks.push(dbContent, padding(dbContent));

  for (const entry of uploadEntries()) {
    const stat = fs.statSync(entry.source);
    if (entry.type === 'dir') {
      chunks.push(tarHeader({ name: entry.name, size: 0, mtime: stat.mtime, type: '5', mode: 0o755 }));
      continue;
    }

    const content = fs.readFileSync(entry.source);
    chunks.push(tarHeader({ name: entry.name, size: content.length, mtime: stat.mtime }));
    chunks.push(content, padding(content));
  }

  chunks.push(Buffer.alloc(1024, 0));
  fs.writeFileSync(targetFile, zlib.gzipSync(Buffer.concat(chunks)));
}

function backupFiles() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((file) => file.startsWith('ed_sistem_') && (file.endsWith('.db') || file.endsWith('.tar.gz')))
    .map((file) => {
      const filePath = path.join(BACKUP_DIR, file);
      const stat = fs.statSync(filePath);
      return {
        ad: file,
        yol: filePath,
        boyut: stat.size,
        mtimeMs: stat.mtimeMs,
        mtime: stat.mtime.toISOString(),
        tur: file.endsWith('.tar.gz') ? 'tam' : 'veritabani',
      };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function yedekAl() {
  if (!fs.existsSync(DB_PATH)) {
    return { ok: false, hata: 'Veritabani dosyasi bulunamadi' };
  }

  checkpointIfOpen();
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(BACKUP_DIR, `ed_sistem_${timestamp}.tar.gz`);

  createFullBackup(target);

  const files = backupFiles();
  for (const oldFile of files.slice(MAX_BACKUPS)) {
    fs.unlinkSync(oldFile.yol);
  }

  return { ok: true, dosya: target, sayi: Math.min(files.length, MAX_BACKUPS) };
}

function gunlukYedekZamanla(saatAraligi = 24) {
  const ms = saatAraligi * 60 * 60 * 1000;
  setTimeout(() => {
    try {
      const sonuc = yedekAl();
      if (sonuc.ok) console.log(`[backup] Tam yedek alindi: ${path.basename(sonuc.dosya)}`);
      else console.warn(`[backup] ${sonuc.hata}`);
    } catch (err) {
      console.error('[backup] Hata:', err.message);
    }
    gunlukYedekZamanla(saatAraligi);
  }, ms);
}

function yedekListesi() {
  return backupFiles().map(({ mtimeMs, ...file }) => file);
}

function yedekGeriYukle(kaynakDosya) {
  const kaynak = path.resolve(kaynakDosya);
  if (!fs.existsSync(kaynak)) {
    return { ok: false, hata: 'Yedek dosyasi bulunamadi' };
  }

  const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'ed_sistem.db');

  if (kaynak.endsWith('.tar.gz')) {
    return tarGzGeriYukle(kaynak, dbPath);
  }

  if (!kaynak.endsWith('.db')) {
    return { ok: false, hata: 'Geri yukleme yalnizca .db veya .tar.gz yedeklerini destekler' };
  }

  let onYedek = null;
  if (fs.existsSync(dbPath)) {
    onYedek = `${dbPath}.pre-restore-${Date.now()}.bak`;
    fs.copyFileSync(dbPath, onYedek);
  }

  fs.copyFileSync(kaynak, dbPath);
  for (const ext of ['-wal', '-shm']) {
    const extra = dbPath + ext;
    if (fs.existsSync(extra)) fs.unlinkSync(extra);
  }

  return { ok: true, dosya: dbPath, on_yedek: onYedek };
}

module.exports = {
  yedekAl,
  yedekGeriYukle,
  yedekListesi,
  gunlukYedekZamanla,
  BACKUP_DIR,
  DB_PATH,
  UPLOADS_DIR,
};
