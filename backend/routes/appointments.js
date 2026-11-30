import express from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  listAppointments,
  createAppointment,
  updateAppointmentStatus,
  getAvailableSlots,
} from '../controllers/appointmentsController.js';

const router = express.Router();

// Public: Check available appointment slots
router.get('/available-slots', getAvailableSlots);

// Public / Authenticated: Book an appointment
router.post(
  '/',
  [
    body('customer_name').notEmpty().withMessage('اسم الزبون مطلوب'),
    body('customer_phone').notEmpty().withMessage('رقم الهاتف مطلوب'),
    body('appointment_date').isISO8601().withMessage('تاريخ الموعد غير صالح'),
    body('appointment_time').notEmpty().withMessage('توقيت الموعد مطلوب'),
  ],
  validate,
  createAppointment
);

// List appointments (Owner, Barber, or Customer)
router.get('/', authenticate, requireRole('owner', 'barber', 'customer'), listAppointments);

// Update appointment status
router.patch('/:id/status', authenticate, requireRole('owner', 'barber', 'customer'), updateAppointmentStatus);

export default router;
