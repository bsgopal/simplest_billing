export async function withIdempotency(models, req, res, routeKey, handler) {
  const rawKey = req.headers['x-idempotency-key'] || req.body?.idempotencyKey;
  const key = rawKey ? String(rawKey).trim() : '';

  if (!key) {
    return handler();
  }

  const scopedKey = `${routeKey}:${key}`;
  try {
    const existing = await models.IdempotencyKey.findOne({ key: scopedKey });
    if (existing) {
      return res.status(existing.statusCode || 200).json(existing.responseBody);
    }
  } catch (err) {
    // Proceed normally if lookup fails
  }

  let capturedStatus = 200;
  let capturedBody = null;
  const originalStatus = res.status.bind(res);
  const originalJson = res.json.bind(res);

  res.status = (code) => {
    capturedStatus = code;
    return originalStatus(code);
  };
  res.json = (body) => {
    capturedBody = body;
    if (capturedStatus >= 200 && capturedStatus < 300 && models.IdempotencyKey) {
      models.IdempotencyKey.create({
        key: scopedKey,
        route: routeKey,
        statusCode: capturedStatus,
        responseBody: body
      }).catch(() => {});
    }
    return originalJson(body);
  };

  return handler();
}
