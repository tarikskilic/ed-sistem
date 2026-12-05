# Üye Profili + Görev Geçmişi (Log) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Üyeye atanmış görevleri kişi özelinde admin-only bir "Görev Geçmişi (log)" olarak göster; tamamlanan görevler Kanban panosunda 1 gün durup sonra log'a düşsün; admin log'dan görevin durumunu geri alabilsin.

**Architecture:** Yeni tablo yok — `gorevler` tablosu `atanan_id` ile log kaynağıdır. `tamamlanma_tarihi` kolonu eklenir; durum `tamamlandi` olunca yazılır, başka duruma geçince NULL'a düşer. Kanban sorgusu 1 günden eski tamamlanmışları SQLite tarafında (`datetime('now','-1 day')`, UTC) filtreler. Profil sayfasına admin-only log bölümü + durum değiştirme (geri al) eklenir.

**Tech Stack:** Node.js + Express 5 (CommonJS), better-sqlite3, React (CRA), `node:test`. Türkçe adlandırma.

**İlgili spec:** `docs/superpowers/specs/2026-06-12-uye-profil-gorev-log-design.md`

---

## Dosya Yapısı

**Backend (`server/`):**
- `db/database.js` — migration: `gorevler.tamamlanma_tarihi` kolonu (Modify)
- `routes/gorevler.js` — `PUT /:id/durum` tamamlanma_tarihi yönetimi + `GET /` Kanban yaş filtresi (Modify)
- `routes/profil.js` — yeni `GET /api/profil/u/:id/gorevler` admin-only (Modify)
- `tests/gorev-log.test.js` — yeni backend testleri (Create)

**Frontend (`client/`):**
- `pages/ProfilGoruntule.js` — admin-only "Görev Geçmişi" bölümü + geri al (Modify)
- `pages/Admin.js` — Üyeler sekmesi: üye ismi `/profil/:id`'ye link (Modify)

---

## Task 1: Migration — `gorevler.tamamlanma_tarihi` kolonu

**Files:**
- Modify: `server/db/database.js` (mevcut `gorevKolonlari` migration bloğu, ~satır 303)

- [ ] **Step 1: Mevcut migration bloğunu bul**

`server/db/database.js` içinde şu blok var:

```js
const gorevKolonlari = db.prepare("PRAGMA table_info(gorevler)").all().map((k) => k.name);
if (!gorevKolonlari.includes('grup_id')) {
  db.prepare("ALTER TABLE gorevler ADD COLUMN grup_id INTEGER REFERENCES gruplar(id)").run();
}
```

- [ ] **Step 2: `tamamlanma_tarihi` kolon kontrolünü ekle**

`grup_id` `if` bloğunun hemen altına ekle (aynı `gorevKolonlari` anlık görüntüsünü kullanır):

```js
if (!gorevKolonlari.includes('tamamlanma_tarihi')) {
  db.prepare("ALTER TABLE gorevler ADD COLUMN tamamlanma_tarihi DATETIME").run();
}
```

- [ ] **Step 3: Migration'ın hatasız çalıştığını doğrula**

Run: `cd server && SEED_ADMIN_PASSWORD=gecici JWT_SECRET=gecici DB_PATH=/tmp/migr-test.db node -e "require('./db/database').init(); const {db}=require('./db/database'); console.log(db.prepare('PRAGMA table_info(gorevler)').all().map(k=>k.name).join(','));"`
Expected: çıktıda `tamamlanma_tarihi` görünür. Sonra: `rm -f /tmp/migr-test.db`

- [ ] **Step 4: Commit**

```bash
git add server/db/database.js
git commit -m "feat: gorevler tablosuna tamamlanma_tarihi kolonu ekle"
```

---

## Task 2: `PUT /:id/durum` — tamamlanma_tarihi yaz/temizle

**Files:**
- Modify: `server/routes/gorevler.js:165` (UPDATE satırı)
- Test: `server/tests/gorev-log.test.js` (Create)

- [ ] **Step 1: Başarısız testi yaz**

`server/tests/gorev-log.test.js` oluştur:

```js
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Log Admin', kullanici_adi: 'logadmin', sifre: 'test1234', admin: 1 });
  const rolId = h.db.prepare('SELECT id FROM roller LIMIT 1').get().id;
  h.kullaniciEkle({ isim: 'Log Uye', kullanici_adi: 'loguye', sifre: 'uye1234', rol_id: rolId });
});

after(() => h.temizlik());

// Yardımcı: admin girişi yapıp bir üyeye görev oluşturur, gorevId döner.
async function gorevOlustur(server, adminToken, atananId, baslik = 'Log Gorev') {
  const res = await h.istek(server, '/api/gorevler', {
    method: 'POST',
    headers: { ...h.authHeader(adminToken), 'Content-Type': 'application/json' },
    body: JSON.stringify({ baslik, atanan_ids: [atananId] }),
  });
  const data = await h.jsonYanit(res);
  return data.gorevler[0].id;
}

describe('gorev tamamlanma_tarihi', () => {
  it('tamamlandi durumunda tamamlanma_tarihi dolar, geri alinca NULL olur', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('loguye').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'logadmin', 'test1234');
      const gorevId = await gorevOlustur(server, admin.token, uyeId);

      // tamamlandi -> tarih dolar
      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      let kayit = h.db.prepare('SELECT durum, tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.equal(kayit.durum, 'tamamlandi');
      assert.ok(kayit.tamamlanma_tarihi, 'tamamlanma_tarihi dolu olmali');

      // geri al (devam) -> tarih NULL
      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'devam' }),
      });
      kayit = h.db.prepare('SELECT durum, tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.equal(kayit.durum, 'devam');
      assert.equal(kayit.tamamlanma_tarihi, null, 'geri alinca tamamlanma_tarihi NULL olmali');

      // tekrar tamamla -> tarih yine dolar
      await h.istek(server, `/api/gorevler/${gorevId}/durum`, {
        method: 'PUT',
        headers: { ...h.authHeader(admin.token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ durum: 'tamamlandi' }),
      });
      kayit = h.db.prepare('SELECT tamamlanma_tarihi FROM gorevler WHERE id = ?').get(gorevId);
      assert.ok(kayit.tamamlanma_tarihi, 'tekrar tamamlaninca tarih yine dolmali');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu gör**

Run: `cd server && npm test -- tests/gorev-log.test.js` (veya `node --test tests/gorev-log.test.js`)
Expected: FAIL — `tamamlanma_tarihi` NULL kalır (henüz yazılmıyor).

- [ ] **Step 3: `PUT /:id/durum` UPDATE'ini değiştir**

`server/routes/gorevler.js` içinde şu satırı:

```js
db.prepare('UPDATE gorevler SET durum = ? WHERE id = ? AND sistem = ?').run(durum, req.params.id, req.aktifSistem);
```

şununla değiştir:

```js
if (durum === 'tamamlandi') {
  db.prepare("UPDATE gorevler SET durum = ?, tamamlanma_tarihi = CURRENT_TIMESTAMP WHERE id = ? AND sistem = ?")
    .run(durum, req.params.id, req.aktifSistem);
} else {
  db.prepare('UPDATE gorevler SET durum = ?, tamamlanma_tarihi = NULL WHERE id = ? AND sistem = ?')
    .run(durum, req.params.id, req.aktifSistem);
}
```

Not: Üstteki `if (gorev.durum === durum) return ...` erken dönüşü korunur — durum gerçekten değişmediğinde no-op kalır (tekrar-tamamlama yalnızca geri-al sonrası farklı durum üzerinden gerçekleşir).

- [ ] **Step 4: Testi çalıştır, geçtiğini gör**

Run: `cd server && node --test tests/gorev-log.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/routes/gorevler.js server/tests/gorev-log.test.js
git commit -m "feat: gorev durumu tamamlandi olunca tamamlanma_tarihi yaz/temizle"
```

---

## Task 3: `GET /gorevler` — Kanban 1 gün yaş filtresi

**Files:**
- Modify: `server/routes/gorevler.js` (`GET /` handler, ~satır 39-78)
- Test: `server/tests/gorev-log.test.js` (mevcut dosyaya ekle)

- [ ] **Step 1: Başarısız testi ekle**

`server/tests/gorev-log.test.js` içine yeni `describe` ekle:

```js
describe('Kanban tamamlanma yas filtresi', () => {
  it('1 gunden eski tamamlanmis gorev panoda gelmez, yeni gelir, aktif gelir', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('loguye').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'logadmin', 'test1234');
      const eskiId = await gorevOlustur(server, admin.token, uyeId, 'Eski Tamamlanan');
      const yeniId = await gorevOlustur(server, admin.token, uyeId, 'Yeni Tamamlanan');
      const aktifId = await gorevOlustur(server, admin.token, uyeId, 'Aktif Gorev');

      // eski: 2 gun once tamamlanmis (dogrudan DB)
      h.db.prepare("UPDATE gorevler SET durum = 'tamamlandi', tamamlanma_tarihi = datetime('now','-2 days') WHERE id = ?").run(eskiId);
      // yeni: 1 saat once tamamlanmis
      h.db.prepare("UPDATE gorevler SET durum = 'tamamlandi', tamamlanma_tarihi = datetime('now','-1 hours') WHERE id = ?").run(yeniId);

      const res = await h.istek(server, '/api/gorevler', { headers: h.authHeader(admin.token) });
      const gorevler = await h.jsonYanit(res);
      const idler = gorevler.map((g) => g.id);

      assert.ok(!idler.includes(eskiId), 'eski tamamlanan panoda olmamali');
      assert.ok(idler.includes(yeniId), 'yeni tamamlanan panoda olmali');
      assert.ok(idler.includes(aktifId), 'aktif gorev panoda olmali');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu gör**

Run: `cd server && node --test tests/gorev-log.test.js`
Expected: FAIL — eski tamamlanan görev hâlâ panoda dönüyor.

- [ ] **Step 3: Filtre fragment'i tanımla**

`server/routes/gorevler.js` içinde `GOREV_SELECT` sabitinin hemen altına ekle:

```js
const PANO_TAMAMLANMA_FILTRESI = `
  AND NOT (
    g.durum = 'tamamlandi'
    AND (g.tamamlanma_tarihi IS NULL OR g.tamamlanma_tarihi < datetime('now', '-1 day'))
  )`;
```

- [ ] **Step 4: Fragment'i tüm board sorgu dallarına ekle**

`GET /` handler'ındaki 6 sorguyu, her birinde `WHERE ...` koşullarından sonra ve `ORDER BY`'dan önce `${PANO_TAMAMLANMA_FILTRESI}` gelecek şekilde güncelle:

```js
// admin + grupId
gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.grup_id = ? ${PANO_TAMAMLANMA_FILTRESI} ORDER BY g.olusturma_tarihi DESC`).all(req.aktifSistem, grupId);
// admin, grup yok
gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? ${PANO_TAMAMLANMA_FILTRESI} ORDER BY g.olusturma_tarihi DESC`).all(req.aktifSistem);
// lider + grupId
gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.grup_id = ? ${PANO_TAMAMLANMA_FILTRESI} ORDER BY g.olusturma_tarihi DESC`).all(req.aktifSistem, grupId);
// uye + grupId
gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.grup_id = ? AND g.atanan_id = ? ${PANO_TAMAMLANMA_FILTRESI} ORDER BY g.olusturma_tarihi DESC`)
  .all(req.aktifSistem, grupId, req.kullanici.id);
// lider gruplari (grupId yok)
gorevler = db.prepare(`
  ${GOREV_SELECT}
  WHERE g.sistem = ? AND (g.atanan_id = ? OR g.grup_id IN (${placeholders}))
  ${PANO_TAMAMLANMA_FILTRESI}
  ORDER BY g.olusturma_tarihi DESC
`).all(req.aktifSistem, req.kullanici.id, ...liderGruplar);
// uye, grup yok
gorevler = db.prepare(`${GOREV_SELECT} WHERE g.sistem = ? AND g.atanan_id = ? ${PANO_TAMAMLANMA_FILTRESI} ORDER BY g.olusturma_tarihi DESC`)
  .all(req.aktifSistem, req.kullanici.id);
```

Her dalın `.all(...)` parametre sırası değişmez (fragment'in parametresi yoktur).

- [ ] **Step 5: Testi çalıştır, geçtiğini gör**

Run: `cd server && node --test tests/gorev-log.test.js`
Expected: PASS (her iki describe bloğu da)

- [ ] **Step 6: Regresyon — mevcut görev testleri hâlâ geçsin**

Run: `cd server && node --test tests/gorev-harita.test.js`
Expected: PASS (admin görev oluşturma/durum testi etkilenmedi — yeni oluşturulan görevler `bekliyor`, filtreden etkilenmez)

- [ ] **Step 7: Commit**

```bash
git add server/routes/gorevler.js server/tests/gorev-log.test.js
git commit -m "feat: Kanban'da 1 gunden eski tamamlanmis gorevleri gizle"
```

---

## Task 4: `GET /api/profil/u/:id/gorevler` — admin-only log endpoint

**Files:**
- Modify: `server/routes/profil.js` (`GET /u/:id` route'unun altına ekle, ~satır 305)
- Test: `server/tests/gorev-log.test.js` (mevcut dosyaya ekle)

- [ ] **Step 1: Başarısız testi ekle**

`server/tests/gorev-log.test.js` içine yeni `describe` ekle:

```js
describe('GET /api/profil/u/:id/gorevler (log)', () => {
  it('admin uyenin tum gorevlerini gorur (aktif + tamamlanmis)', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('loguye').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'logadmin', 'test1234');
      const res = await h.istek(server, `/api/profil/u/${uyeId}/gorevler`, { headers: h.authHeader(admin.token) });
      assert.equal(res.status, 200);
      const gorevler = await h.jsonYanit(res);
      assert.ok(Array.isArray(gorevler));
      // Onceki tasklarda bu uyeye gorevler atanmisti — en az 1 olmali
      assert.ok(gorevler.length >= 1, 'uyenin gorevleri donmeli');
      assert.ok('atayan_isim' in gorevler[0], 'atayan_isim alani olmali');
      assert.ok('tamamlanma_tarihi' in gorevler[0], 'tamamlanma_tarihi alani olmali');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('non-admin 403 alir', async () => {
    const uyeId = h.db.prepare('SELECT id FROM kullanicilar WHERE kullanici_adi = ?').get('loguye').id;
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const uye = await h.girisYap(server, 'loguye', 'uye1234');
      const res = await h.istek(server, `/api/profil/u/${uyeId}/gorevler`, { headers: h.authHeader(uye.token) });
      assert.equal(res.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('olmayan uye icin 404', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'logadmin', 'test1234');
      const res = await h.istek(server, '/api/profil/u/999999/gorevler', { headers: h.authHeader(admin.token) });
      assert.equal(res.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
```

- [ ] **Step 2: Testi çalıştır, başarısız olduğunu gör**

Run: `cd server && node --test tests/gorev-log.test.js`
Expected: FAIL — endpoint yok (404 yerine 200 beklenen testte tutmaz / route bulunamaz).

- [ ] **Step 3: Endpoint'i ekle**

`server/routes/profil.js` içinde `GET /u/:id` route handler'ının (`res.json({ kullanici... })` ile biten) hemen altına ekle. `adminMiddleware` zaten satır 6'da import edilmiş:

```js
// GET /api/profil/u/:id/gorevler - Admin: uyenin tum gorev gecmisi (log)
router.get('/u/:id/gorevler', authMiddleware, adminMiddleware, (req, res) => {
  const hedefId = parseInt(req.params.id, 10);
  const uye = db.prepare('SELECT id FROM kullanicilar WHERE id = ?').get(hedefId);
  if (!uye) return res.status(404).json({ hata: 'Kullanıcı bulunamadı' });

  const gorevler = db.prepare(`
    SELECT g.id, g.baslik, g.aciklama, g.durum, g.son_tarih,
           g.olusturma_tarihi, g.tamamlanma_tarihi,
           atayan.isim AS atayan_isim, gr.isim AS grup_isim, gr.renk AS grup_renk
    FROM gorevler g
    LEFT JOIN kullanicilar atayan ON g.atayan_id = atayan.id
    LEFT JOIN gruplar gr ON g.grup_id = gr.id
    WHERE g.atanan_id = ? AND g.sistem = ?
    ORDER BY (g.durum = 'tamamlandi') ASC,
             COALESCE(g.tamamlanma_tarihi, g.olusturma_tarihi) DESC
  `).all(hedefId, req.aktifSistem);
  res.json(gorevler);
});
```

- [ ] **Step 4: Testi çalıştır, geçtiğini gör**

Run: `cd server && node --test tests/gorev-log.test.js`
Expected: PASS (tüm describe blokları)

- [ ] **Step 5: Tüm backend test paketini çalıştır (regresyon)**

Run: `cd server && npm test`
Expected: Tüm dosyalar PASS.

- [ ] **Step 6: Commit**

```bash
git add server/routes/profil.js server/tests/gorev-log.test.js
git commit -m "feat: admin-only uye gorev gecmisi endpoint'i (/profil/u/:id/gorevler)"
```

---

## Task 5: ProfilGoruntule — admin-only Görev Geçmişi + geri al

**Files:**
- Modify: `client/src/pages/ProfilGoruntule.js`

> Not: Bu sayfa için otomatik test yok (proje frontend'inde sayfa testleri standart değil). Doğrulama: `npm run build` + manuel göz kontrolü (Step 6).

- [ ] **Step 1: Import'ları ekle**

`client/src/pages/ProfilGoruntule.js` üst kısmındaki import'lara ekle:

```js
import { useAuth } from '../context/AuthContext';
import { sqliteTarihiOku } from '../utils/tarih';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import toast from 'react-hot-toast';
import { ClipboardList } from 'lucide-react';
```

(`lucide-react`'ten zaten import var: `ArrowLeft, GitBranch, Link as LinkIcon, Lock` — bu satıra `ClipboardList` ekle.)

- [ ] **Step 2: Durum etiketi sabiti + state + veri çekme**

Dosyanın tepesine (component dışına) ekle:

```js
const DURUM_ETIKET = {
  bekliyor: { label: 'Yapılacak', sinif: 'badge-gray' },
  devam: { label: 'Devam ediyor', sinif: 'badge-blue' },
  test: { label: 'Test edilecek', sinif: 'badge-purple' },
  tamamlandi: { label: 'Tamamlandı', sinif: 'badge-green' },
};
const DURUM_SECENEKLERI = ['bekliyor', 'devam', 'test', 'tamamlandi'];
```

`ProfilGoruntule` component'i içinde, mevcut `const { id } = useParams();` satırının altına ekle:

```js
const { kullanici: aktifKullanici } = useAuth();
const adminMi = Boolean(aktifKullanici?.admin);
const [gorevGecmisi, setGorevGecmisi] = useState([]);
```

Mevcut `useEffect`'in altına yeni bir effect ekle:

```js
useEffect(() => {
  if (!adminMi) {
    setGorevGecmisi([]);
    return;
  }
  api.get(`/profil/u/${id}/gorevler`)
    .then((res) => setGorevGecmisi(res.data))
    .catch(() => setGorevGecmisi([]));
}, [id, adminMi]);
```

- [ ] **Step 3: Durum değiştirme (geri al) fonksiyonu**

Component içinde, `useEffect`'lerin altına ekle:

```js
async function durumDegistir(gorevId, durum) {
  const onceki = gorevGecmisi;
  setGorevGecmisi((prev) =>
    prev.map((g) => (g.id === gorevId
      ? { ...g, durum, tamamlanma_tarihi: durum === 'tamamlandi' ? new Date().toISOString() : null }
      : g))
  );
  try {
    await api.put(`/gorevler/${gorevId}/durum`, { durum });
    toast.success('Durum güncellendi');
  } catch {
    setGorevGecmisi(onceki);
    toast.error('Güncelleme başarısız');
  }
}
```

- [ ] **Step 4: Görev Geçmişi kartını render et**

Mevcut "Rozetler" kartının (`<div className="card p-5"> ... Rozetler ...`) **kapanış `</div>`'inden sonra**, ana `</div>` (sayfa kapanışı) öncesine ekle:

```jsx
{adminMi && (
  <div className="card p-5 mt-5">
    <div className="flex items-center gap-2 mb-4">
      <ClipboardList size={18} className="text-[#10B981]" />
      <h2 className="font-semibold text-white">Görev Geçmişi</h2>
      <span className="text-xs text-gray-500">(yalnızca yöneticiler görür)</span>
    </div>

    {gorevGecmisi.length === 0 ? (
      <p className="text-gray-500 text-sm">Bu üyeye atanmış görev yok.</p>
    ) : (
      <ul className="space-y-3">
        {gorevGecmisi.map((gorev) => {
          const durum = DURUM_ETIKET[gorev.durum] || DURUM_ETIKET.bekliyor;
          return (
            <li key={gorev.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-100 break-words">{gorev.baslik}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span className={durum.sinif}>{durum.label}</span>
                    {gorev.grup_isim && (
                      <span className="inline-flex items-center gap-1">
                        <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: gorev.grup_renk || '#6B7280' }} />
                        {gorev.grup_isim}
                      </span>
                    )}
                    {gorev.atayan_isim && <span>Atayan: {gorev.atayan_isim}</span>}
                    {gorev.tamamlanma_tarihi && (
                      <span>Tamamlandı: {format(sqliteTarihiOku(gorev.tamamlanma_tarihi), 'd MMM yyyy HH:mm', { locale: tr })}</span>
                    )}
                  </div>
                </div>
                <select
                  value={gorev.durum}
                  onChange={(e) => durumDegistir(gorev.id, e.target.value)}
                  className="shrink-0 text-[11px] bg-white/[0.05] border border-white/10 rounded-md px-2 py-1 text-gray-300 focus:outline-none focus:border-[#10B981]/50"
                  title="Durumu değiştir / geri al"
                >
                  {DURUM_SECENEKLERI.map((d) => (
                    <option key={d} value={d}>{DURUM_ETIKET[d].label}</option>
                  ))}
                </select>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </div>
)}
```

- [ ] **Step 5: ESLint/build kontrolü**

Run: `cd client && npm run build`
Expected: Build başarılı, ProfilGoruntule ile ilgili ESLint hatası yok.

- [ ] **Step 6: Manuel doğrulama**

`server` (`npm run dev`) ve `client` (`npm start`) çalışırken:
- Admin olarak `/profil/<bir_uye_id>` aç → "Görev Geçmişi" kartı görünür, görevler listelenir.
- Bir görevin select'inden durumu "Devam ediyor"a çek → toast "Durum güncellendi", tamamlanma tarihi kaybolur; o görev Görevler panosuna geri döner.
- Normal üye hesabıyla başka birinin profilini aç → "Görev Geçmişi" kartı **görünmez** (istatistik/rozet görünür).

- [ ] **Step 7: Commit**

```bash
git add client/src/pages/ProfilGoruntule.js
git commit -m "feat: profil sayfasina admin-only gorev gecmisi + durum geri alma"
```

---

## Task 6: Admin Üyeler sekmesi — üye ismi profil linki

**Files:**
- Modify: `client/src/pages/Admin.js` (import + ~satır 698)

- [ ] **Step 1: react-router-dom Link import'u ekle**

`client/src/pages/Admin.js` ilk satırının (`import { useState, useEffect } from 'react';`) hemen altına ekle:

```js
import { Link } from 'react-router-dom';
```

- [ ] **Step 2: Üye ismini link yap**

`UyelerSekmesi` içindeki üye satırında (mevcut):

```jsx
<div className="font-medium text-gray-800">{uye.isim}</div>
```

şununla değiştir:

```jsx
<Link
  to={`/profil/${uye.id}`}
  className="font-medium text-gray-800 hover:text-[#10B981] hover:underline transition-colors"
  title="Profili ve görev geçmişini aç"
>
  {uye.isim}
</Link>
```

- [ ] **Step 3: Build kontrolü**

Run: `cd client && npm run build`
Expected: Build başarılı.

- [ ] **Step 4: Manuel doğrulama**

Admin panel → Üyeler sekmesi → bir üye ismine tıkla → `/profil/:id` açılır ve Görev Geçmişi görünür.

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/Admin.js
git commit -m "feat: admin uyeler sekmesinde uye ismini profile linkle"
```

---

## Self-Review Notları

- **Spec §3.1 (migration):** Task 1. ✔
- **Spec §3.2 (durum + Kanban filtre):** Task 2 + Task 3. ✔
- **Spec §3.3 (log endpoint):** Task 4. ✔
- **Spec §4.2 (ProfilGoruntule log + geri al):** Task 5. ✔
- **Spec §4.3 (Admin üye link):** Task 6. ✔
- **Spec §4.1 (Gorevler.js):** Değişiklik gerekmez — backend filtrelediği için Kanban kendiliğinden doğru davranır. Bilinçli olarak ayrı task yok.
- **Spec §6 (testler):** Task 2/3/4 testleri tüm vakaları kapsar (tarih yaz/temizle, tekrar tamamlama, yaş filtresi 3 vakası, endpoint 200/403/404).
- **Saat dilimi:** Task 5 Step 4'te `sqliteTarihiOku` (UTC→yerel) kullanıldı. ✔
- **Tip tutarlılığı:** `durumDegistir` (Task 5), `DURUM_ETIKET`/`DURUM_SECENEKLERI` adları kart render'ında tutarlı. Endpoint alan adları (`atayan_isim`, `grup_isim`, `grup_renk`, `tamamlanma_tarihi`) Task 4 SELECT ile Task 5 render arasında eşleşiyor. ✔
- **Seed tuzağı:** Testler `'admin'` yerine `logadmin`/`loguye` kullanır (CLAUDE.md §5). ✔
