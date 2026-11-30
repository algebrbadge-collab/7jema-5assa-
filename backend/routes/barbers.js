import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import {
  listBarbers,
  createBarber,
  updateBarber,
  deleteBarber,
  getCommissionHistory,
  getBarberTransactions,
} from '../controllers/barbersController.js';

const router = Router();

// GET /api/barbers
router.get(
  '/',
  asyncHandler(listBarbers)
);

// GET /api/barbers/:id/commission-history
router.get(
  '/:id/commission-history',
  requireRole('owner'),
  asyncHandler(getCommissionHistory)
);

// GET /api/barbers/:id/transactions
router.get(
  '/:id/transactions',
  requireRole('owner', 'barber'),
  asyncHandler(getBarberTransactions)
);

// POST /api/barbers
router.post(
  '/',
  requireRole('owner'),
  [
    body('commission_rate')
      .notEmpty().withMessage('نسبة العمولة مطلوبة')
      .isFloat({ min: 0, max: 100 }).withMessage('نسبة العمولة يجب أن تكون بين 0 و100'),
  ],
  validate,
  asyncHandler(createBarber)
);

// PUT /api/barbers/:id
router.put(
  '/:id',
  requireRole('owner'),
  asyncHandler(updateBarber)
);

// PATCH /api/barbers/:id/deactivate
router.patch(
  '/:id/deactivate',
  requireRole('owner'),
  asyncHandler(deleteBarber)
);

// DELETE /api/barbers/:id  (soft delete)
router.delete(
  '/:id',
  requireRole('owner'),
  asyncHandler(deleteBarber)
);

export default router;
