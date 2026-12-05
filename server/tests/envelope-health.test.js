const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

before(() => {
  h.kurulum();
  h.kullaniciEkle({ isim: 'Zarf Admin', kullanici_adi: 'zarfadmin', sifre: 'test1234', admin: 1 });
});

after(() => h.temizlik());

describe('API zarfı (OPS-2)', () => {
  it('başarılı yanıt success+data döner', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/api/health');
      assert.equal(response.status, 200);
      const raw = await response.json();
      assert.equal(raw.success, true);
      assert.equal(raw.data.status, 'ok');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('hata yanıtı success false + hata + error.message döner', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/api/auth/giris', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kullanici_adi: 'yok', sifre: 'x' }),
      });
      assert.equal(response.status, 401);
      const raw = await response.json();
      assert.equal(raw.success, false);
      assert.ok(raw.hata);
      assert.equal(raw.error.message, raw.hata);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('health & metrics (OPS-3)', () => {
  it('GET /api/health public erişilebilir', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const response = await h.istek(server, '/api/health');
      const data = await h.jsonYanit(response);
      assert.equal(data.status, 'ok');
      assert.equal(data.db, 'ok');
      assert.ok(data.uptime_s >= 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GET /api/admin/metrics admin metrik döner', async () => {
    const app = h.createApp();
    const server = await h.dinleyiciBaslat(app);
    try {
      const admin = await h.girisYap(server, 'zarfadmin', 'test1234');
      await h.istek(server, '/api/health', { headers: h.authHeader(admin.token) });
      const response = await h.istek(server, '/api/admin/metrics', { headers: h.authHeader(admin.token) });
      assert.equal(response.status, 200);
      const metrics = await h.jsonYanit(response);
      assert.ok(metrics.requests >= 1);
      assert.ok(typeof metrics.avg_ms === 'number');
      assert.ok(metrics.by_status);
      assert.ok(metrics.kullanim);
      assert.ok(typeof metrics.kullanim.toplam_uye === 'number');
      assert.ok(typeof metrics.kullanim.haftalik_aktif_uye === 'number');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
