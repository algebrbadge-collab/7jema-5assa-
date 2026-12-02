import express from 'express';
import rateLimit from 'express-rate-limit';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { parseRegistrationEmail } from '../utils/adminSignupCode.js';
import {
  registerOwner,
  registerCustomer,
  login,
  verifyPin,
  changePin,
  togglePin,
  changePassword,
  forgotPassword,
  resetPassword,
  getMe,
  createRealtimeToken,
  updateProfile,
  updateShopProfile,
  getSessions,
  logoutAllSessions,
  logoutSession,
  refreshSession,
  getSecurityLogs,
  recordActivity,
} from '../controllers/authController.js';

const router = express.Router();

// Stricter rate limit for login and PIN verification
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30, // 30 attempts per 15 min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'محاولات دخول كثيرة جداً. يرجى الانتظار 15 دقيقة.' },
});

// POST /api/auth/register-owner
router.post(
  '/register-owner',
  [
    body('full_name').notEmpty().withMessage('الاسم الكامل مطلوب'),
    body('email').custom((v) => parseRegistrationEmail(v).isValidEmail).withMessage('البريد الإلكتروني غير صالح'),
    body('password').isLength({ min: 8 }).withMessage('كلمة المرور يجب أن تكون 8 أحرف على الأقل'),
    body('shop_name').optional(),
    body('pin').optional().isLength({ min: 4, max: 6 }).withMessage('رمز PIN يجب أن يكون من 4 إلى 6 أرقام'),
  ],
  validate,
  registerOwner
);

// POST /api/auth/register-customer
router.post(
  '/register-customer',
  [
    body('full_name').notEmpty().withMessage('الاسم الكامل مطلوب'),
    body('email').custom((v) => parseRegistrationEmail(v).isValidEmail).withMessage('البريد الإلكتروني غير صالح'),
    body('password').isLength({ min: 8 }).withMessage('كلمة المرور يجب أن تكون 8 أحرف على الأقل'),
  ],
  validate,
  registerCustomer
);

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  [
    body('email').custom((v) => parseRegistrationEmail(v).isValidEmail).withMessage('البريد الإلكتروني غير صالح'),
    body('password').notEmpty().withMessage('كلمة المرور مطلوبة'),
  ],
  validate,
  login
);

// POST /api/auth/verify-pin
router.post(
  '/verify-pin',
  authenticate,
  requireRole('owner'),
  authLimiter,
  [
    body('pin').notEmpty().withMessage('رمز PIN مطلوب'),
  ],
  validate,
  verifyPin
);

// POST /api/auth/change-pin (Owner only)
router.post(
  '/change-pin',
  authenticate,
  requireRole('owner'),
  [
    body('current_password').notEmpty().withMessage('كلمة المرور الحالية مطلوبة'),
    body('new_pin').isLength({ min: 4, max: 6 }).withMessage('رمز PIN الجديد يجب أن يكون من 4 إلى 6 أرقام'),
  ],
  validate,
  changePin
);

// POST /api/auth/toggle-pin (Owner only)
router.post(
  '/toggle-pin',
  authenticate,
  requireRole('owner'),
  togglePin
);

// POST /api/auth/change-password
router.post(
  '/change-password',
  authenticate,
  [
    body('current_password').notEmpty().withMessage('كلمة المرور الحالية مطلوبة'),
    body('new_password').isLength({ min: 8 }).withMessage('كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل'),
  ],
  validate,
  changePassword
);

// POST /api/auth/forgot-password
router.post('/forgot-password', authLimiter, forgotPassword);

// POST /api/auth/reset-password
router.post('/reset-password', authLimiter, resetPassword);

// GET /api/auth/me
router.get('/me', authenticate, getMe);
router.post('/realtime-token', authenticate, createRealtimeToken);

// PUT /api/auth/profile (Update personal profile: full_name, phone)
router.put(
  '/profile',
  authenticate,
  [
    body('full_name').optional().trim().notEmpty().withMessage('الاسم لا يمكن أن يكون فارغاً'),
    body('phone').optional().trim().isLength({ max: 40 }).withMessage('رقم الهاتف طويل جداً'),
  ],
  validate,
  updateProfile
);

// PUT /api/auth/shop-profile (Owner only)
router.put(
  '/shop-profile',
  authenticate,
  requireRole('owner'),
  [
    body('name').optional().trim().notEmpty().withMessage('اسم الصالون مطلوب'),
    body('name_ar').optional().trim().notEmpty().withMessage('اسم الصالون بالعربية مطلوب'),
    body('phone').optional().trim().isLength({ max: 40 }).withMessage('رقم الهاتف طويل جداً'),
    body('address').optional().trim().isLength({ max: 200 }).withMessage('العنوان طويل جداً'),
    body('working_hours').optional().trim().isLength({ max: 100 }).withMessage('ساعات العمل طويلة جداً'),
  ],
  validate,
  updateShopProfile
);

// GET /api/auth/sessions
router.get('/sessions', authenticate, getSessions);

// POST /api/auth/logout-all
router.post('/logout-all', authenticate, logoutAllSessions);
router.post('/logout', authenticate, logoutSession);
router.post('/refresh', authenticate, refreshSession);
router.post('/activity', authenticate, recordActivity);

// GET /api/auth/security-logs (Owner only)
router.get('/security-logs', authenticate, requireRole('owner'), getSecurityLogs);

export default router;
