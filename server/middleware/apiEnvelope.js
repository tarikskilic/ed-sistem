function hataMesaji(body) {
  if (!body) return 'Hata';
  if (typeof body === 'string') return body;
  return body.hata || body.error?.message || body.mesaj || 'Hata';
}

function apiEnvelope(req, res, next) {
  if (!req.originalUrl.startsWith('/api')) {
    return next();
  }

  const originalJson = res.json.bind(res);

  res.json = (body) => {
    if (res.statusCode >= 400) {
      const message = hataMesaji(body);
      const envelope = {
        success: false,
        data: null,
        error: { message },
        hata: message,
      };

      if (body && typeof body === 'object') {
        for (const [key, value] of Object.entries(body)) {
          if (!['hata', 'error', 'success', 'data', 'mesaj'].includes(key)) {
            envelope[key] = value;
          }
        }
      }

      return originalJson(envelope);
    }

    if (body && typeof body === 'object' && body.success === true) {
      return originalJson(body);
    }

    return originalJson({ success: true, data: body });
  };

  next();
}

module.exports = apiEnvelope;
