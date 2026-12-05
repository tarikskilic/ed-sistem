const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { gecerliEposta } = require('../utils/validate');
const { rateLimit } = require('../middleware/rateLimit');

describe('gecerliEposta', () => {
  it('geçerli adresleri kabul eder', () => {
    assert.equal(gecerliEposta('test@example.com'), true);
    assert.equal(gecerliEposta('  user@domain.co  '), true);
  });

  it('geçersiz adresleri reddeder', () => {
    assert.equal(gecerliEposta(''), false);
    assert.equal(gecerliEposta('not-an-email'), false);
    assert.equal(gecerliEposta('a@b'), false);
    assert.equal(gecerliEposta(null), false);
  });
});

describe('rateLimit', () => {
  it('limit aşımında 429 döner', () => {
    const limiter = rateLimit({
      windowMs: 60_000,
      max: 2,
      keyFn: () => 'test-key',
    });

    const req = { ip: '127.0.0.1' };
    let statusCode = null;
    let body = null;
    const res = {
      status(code) { statusCode = code; return this; },
      json(payload) { body = payload; },
    };
    let nextCount = 0;
    const next = () => { nextCount += 1; };

    limiter(req, res, next);
    limiter(req, res, next);
    assert.equal(nextCount, 2);

    limiter(req, res, next);
    assert.equal(nextCount, 2);
    assert.equal(statusCode, 429);
    assert.equal(body.hata, 'Çok fazla istek. Lütfen biraz bekleyin.');
  });
});
