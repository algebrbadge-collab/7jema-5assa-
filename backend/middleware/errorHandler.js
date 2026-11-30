/**
 * Global Express error handler.
 * Catches errors forwarded via next(err). In production, internal error
 * details are never leaked to the client; the request id is returned so the
 * failure can be correlated with server logs.
 */
export function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  console.error(`[ErrorHandler] ${req?.id || '-'} ${req?.method} ${req?.originalUrl} →`, err);

  if (res.headersSent) return;

  // Multer file size error
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, error: 'الملف كبير جداً. الحد الأقصى 5 ميغابايت.' });
  }

  // Multer unexpected field
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ success: false, error: 'حقل ملف غير متوقع.' });
  }

  // Express JSON parse error / payload too large
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'صيغة البيانات المرسلة غير صالحة.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'حجم الطلب يتجاوز الحد المسموح.' });
  }

  const isProd = process.env.NODE_ENV === 'production';
  const message = status >= 500 && isProd
    ? 'حدث خطأ داخلي في الخادم'
    : (err.message || 'Internal server error');

  res.status(status).json({ success: false, error: message, request_id: req?.id });
}

/**
 * Wraps an async route handler to catch rejected promises
 * and forward them to the error handler.
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
