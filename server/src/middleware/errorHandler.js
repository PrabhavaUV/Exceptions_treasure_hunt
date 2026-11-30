/**
 * Operational application error with HTTP status code and optional machine-readable code.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, code = undefined, extra = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}

/**
 * Fallback 404 handler for unmatched API routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

/**
 * Centralized JSON error middleware conforming to { error, code? }.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    const body = { error: err.message, ...(err.extra || {}) };
    if (err.code) body.code = err.code;
    return res.status(err.statusCode).json(body);
  }

  if (err?.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      error: messages.join('; ') || 'Validation failed',
      code: 'VALIDATION_ERROR',
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: `Invalid ${err.path || 'identifier'} format`,
      code: 'INVALID_ID',
    });
  }

  if (err?.code === 11000) {
    const duplicateField = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'field';
    return res.status(409).json({
      error: `Duplicate value for ${duplicateField}`,
      code: 'DUPLICATE_KEY',
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'Invalid or expired authentication token',
      code: 'INVALID_TOKEN',
    });
  }

  console.error('[Server Error]', err);
  return res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}
