import { Router } from 'express';
import { body, header, param, query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import {
  listTransactions,
  createTransaction,
  voidTransaction,
  getTransactionSummary,
} from '../controllers/transactionsController.js';

const router = Router();

// GET /api/transactions/summary  — must be before /:id routes
router.get(
  '/summary',
  requireRole('owner', 'barber'),
  [
    query('date_from').optional().isISO8601().withMessage('تاريخ البداية غير صالح'),
    query('date_to').optional().isISO8601().withMessage('تاريخ النهاية غير صالح'),
    query('barber_id').optional().isUUID().withMessage('معرّف الحلاق غير صالح'),
  ],
  validate,
  asyncHandler(getTransactionSummary)
);

// GET /api/transactions
router.get(
  '/',
  requireRole('owner', 'barber'),
  [
    query('barber_id').optional().isUUID().withMessage('معرّف الحلاق غير صالح'),
    query('date_from').optional().isISO8601().withMessage('تاريخ البداية غير صالح'),
    query('date_to').optional().isISO8601().withMessage('تاريخ النهاية غير صالح'),
    query('payment_status').optional().isIn(['paid', 'pending']).withMessage('حالة الدفع يجب أن تكون paid أو pending'),
    query('limit').optional().isInt({ min: 1, max: 200 }).withMessage('الحد الأقصى يجب أن يكون بين 1 و200'),
    query('offset').optional().isInt({ min: 0 }).withMessage('الإزاحة يجب أن تكون صفرًا أو أكثر'),
  ],
  validate,
  asyncHandler(listTransactions)
);

// POST /api/transactions
router.post(
  '/',
  requireRole('owner', 'barber'),
  [
    header('Idempotency-Key').isUUID().withMessage('معرّف العملية مطلوب ويجب أن يكون UUID صالحاً'),
    body('barber_id')
      .notEmpty().withMessage('معرّف الحلاق مطلوب'),
    body('service_id').optional(),
    body('custom_price')
      .optional(),
    body('payment_method').optional(),
    body('payment_status').optional(),
    body('transaction_date').optional(),
    body('notes').optional(),
  ],
  validate,
  asyncHandler(createTransaction)
);

// PUT and PATCH /api/transactions/:id/void
const handleVoid = asyncHandler(async (req, res, next) => {
  if (!req.body.void_reason && req.body.reason) {
    req.body.void_reason = req.body.reason;
  }
  return voidTransaction(req, res, next);
});

router.put('/:id/void', requireRole('owner'), handleVoid);
router.patch('/:id/void', requireRole('owner'), handleVoid);

export default router;
