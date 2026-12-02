import express from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  createInvitation,
  getInvitationByToken,
  acceptInvitation,
  listInvitations,
  revokeInvitation,
} from '../controllers/invitationsController.js';

const router = express.Router();

const acceptValidation = [
  body('password').isLength({ min: 8 }).withMessage('كلمة المرور يجب أن تكون 8 أحرف على الأقل'),
];

// Public routes for invited barber
router.get('/verify/:token', getInvitationByToken);
router.post('/accept/:token', acceptValidation, validate, acceptInvitation);
router.post('/:token/accept', acceptValidation, validate, acceptInvitation);

// Protected routes (Owner only)
router.get('/', authenticate, requireRole('owner'), listInvitations);
router.post(
  '/',
  authenticate,
  requireRole('owner'),
  [
    body('barber_name').notEmpty().withMessage('اسم الحلاق مطلوب'),
    body('commission_rate').optional().isFloat({ min: 0, max: 100 }),
  ],
  validate,
  createInvitation
);
router.delete('/:id', authenticate, requireRole('owner'), revokeInvitation);

export default router;
