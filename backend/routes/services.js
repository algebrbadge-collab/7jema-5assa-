import { Router } from 'express';
import { body } from 'express-validator';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  listServices,
  createService,
  updateService,
  deleteService,
} from '../controllers/servicesController.js';

const router = Router();

// GET /api/services
router.get('/', asyncHandler(listServices));

// POST /api/services
router.post(
  '/',
  authenticate,
  requireRole('owner'),
  [
    body('price').notEmpty().withMessage('سعر الخدمة مطلوب'),
  ],
  validate,
  asyncHandler(createService)
);

// PUT /api/services/:id
router.put('/:id', authenticate, requireRole('owner'), asyncHandler(updateService));

// DELETE /api/services/:id
router.delete('/:id', authenticate, requireRole('owner'), asyncHandler(deleteService));

export default router;
