import { validationResult } from 'express-validator';

/**
 * Middleware that reads express-validator results and returns 400 with field
 * errors if any exist. The headline `error` is the first specific reason (in
 * Arabic, like every other API message) so the UI can show and translate it,
 * instead of a generic English "Validation failed".
 */
export function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const details = errors.array().map((e) => ({ field: e.path, message: e.msg }));
    return res.status(400).json({
      success: false,
      error: details[0]?.message || 'البيانات المرسلة غير صالحة',
      details,
    });
  }
  next();
}
