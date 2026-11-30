import { Router } from 'express';
import { body, header } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import {
  listSettlements,
  createSettlement,
  voidSettlement,
  getBarberSettlements,
} from '../controllers/settlementsController.js';

const router = Router();

// GET /api/settlements
router.get('/', requireRole('owner', 'barber'), asyncHandler(listSettlements));

// GET /api/settlements/barber/:id
router.get('/barber/:id', requireRole('owner', 'barber'), asyncHandler(getBarberSettlements));

// POST /api/settlements and /api/settlements/payments
const handleCreateSettlement = [
  header('Idempotency-Key').isUUID().withMessage('معرّف العملية مطلوب ويجب أن يكون UUID صالحاً'),
  body('barber_id').notEmpty().withMessage('معرّف الحلاق مطلوب'),
  body('amount').isFloat({ gt: 0 }).withMessage('مبلغ الدفعة يجب أن يكون رقماً موجباً'),
  body('payment_method').optional().isIn(['cash', 'bank_transfer', 'transfer', 'card', 'other']),
  validate,
  requireRole('owner'),
  asyncHandler(createSettlement)
];

router.post('/', handleCreateSettlement);
router.post('/payments', handleCreateSettlement);

// PUT and PATCH /api/settlements/:id/void
const handleVoid = asyncHandler(async (req, res, next) => {
  if (!req.body.void_reason && req.body.reason) {
    req.body.void_reason = req.body.reason;
  }
  return voidSettlement(req, res, next);
});

router.put('/:id/void', requireRole('owner'), handleVoid);
router.patch('/:id/void', requireRole('owner'), handleVoid);

export default router;
