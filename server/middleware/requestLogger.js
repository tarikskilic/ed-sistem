const metrics = {
  startedAt: Date.now(),
  requests: 0,
  errors: 0,
  totalMs: 0,
  byStatus: {},
};

function requestLoggerMiddleware(req, res, next) {
  const baslangic = Date.now();

  res.on('finish', () => {
    const sure = Date.now() - baslangic;
    metrics.requests += 1;
    metrics.totalMs += sure;
    metrics.byStatus[res.statusCode] = (metrics.byStatus[res.statusCode] || 0) + 1;
    if (res.statusCode >= 400) metrics.errors += 1;

    const satir = JSON.stringify({
      t: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: sure,
      ip: req.ip,
    });
    if (res.statusCode >= 500) console.error(satir);
    else if (process.env.LOG_LEVEL !== 'quiet') console.log(satir);
  });

  next();
}

requestLoggerMiddleware.getMetrics = () => ({
  uptime_ms: Date.now() - metrics.startedAt,
  requests: metrics.requests,
  errors: metrics.errors,
  avg_ms: metrics.requests > 0 ? Math.round(metrics.totalMs / metrics.requests) : 0,
  by_status: { ...metrics.byStatus },
  memory: process.memoryUsage(),
  node: process.version,
});

module.exports = requestLoggerMiddleware;
