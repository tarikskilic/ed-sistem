const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

process.env.UPLOAD_SIGN_SECRET = 'test-upload-secret';
const { imzaUret, imzaDogrula } = require('../utils/uploadSign');

describe('uploadSign HMAC imza', () => {
  const yol = '/uploads/kaynaklar/dosya_1.pdf';

  it('üretilen imza doğrulanır', () => {
    const { exp, sig } = imzaUret(yol);
    assert.equal(imzaDogrula(yol, exp, sig), true);
  });

  it('farklı yol için imza reddedilir (tek dosyaya scope)', () => {
    const { exp, sig } = imzaUret(yol);
    assert.equal(imzaDogrula('/uploads/kaynaklar/baska.pdf', exp, sig), false);
  });

  it('kurcalanmış imza reddedilir', () => {
    const { exp, sig } = imzaUret(yol);
    assert.equal(imzaDogrula(yol, exp, `${sig}x`), false);
    assert.equal(imzaDogrula(yol, exp, 'AAAA'), false);
  });

  it('süresi geçmiş imza reddedilir', () => {
    const { sig } = imzaUret(yol);
    const gecmis = Date.now() - 1000;
    assert.equal(imzaDogrula(yol, gecmis, sig), false);
  });

  it('eksik/boş parametre reddedilir', () => {
    const { exp, sig } = imzaUret(yol);
    assert.equal(imzaDogrula(yol, exp, ''), false);
    assert.equal(imzaDogrula(yol, 'abc', sig), false);
  });
});

describe('uploadAuth middleware', () => {
  let uploadAuth;
  before(() => {
    uploadAuth = require('../middleware/uploadAuth').uploadAuth;
  });

  function sahteYanit() {
    return {
      kod: null,
      govde: null,
      basliklar: {},
      setHeader(k, v) { this.basliklar[k] = v; },
      status(k) { this.kod = k; return this; },
      json(b) { this.govde = b; return this; },
    };
  }

  it('imzasız istek 401 döner + Referrer-Policy set edilir', () => {
    const req = { method: 'GET', baseUrl: '/uploads', path: '/x.pdf', query: {} };
    const res = sahteYanit();
    let next = false;
    uploadAuth(req, res, () => { next = true; });
    assert.equal(res.kod, 401);
    assert.equal(next, false);
    assert.equal(res.basliklar['Referrer-Policy'], 'no-referrer');
  });

  it('geçerli imza ile next() çağrılır', () => {
    const yol = '/uploads/x.pdf';
    const { exp, sig } = imzaUret(yol);
    const req = { method: 'GET', baseUrl: '/uploads', path: '/x.pdf', query: { exp, sig } };
    const res = sahteYanit();
    let next = false;
    uploadAuth(req, res, () => { next = true; });
    assert.equal(next, true);
    assert.equal(res.kod, null);
  });

  it('POST 405 döner', () => {
    const req = { method: 'POST', baseUrl: '/uploads', path: '/x.pdf', query: {} };
    const res = sahteYanit();
    uploadAuth(req, res, () => {});
    assert.equal(res.kod, 405);
  });
});
