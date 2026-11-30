import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireRole } from '../middleware/auth.js';
import {
  getProfitLoss,
  getCashFlow,
  getBarberReport,
  exportReport,
} from '../controllers/reportsController.js';

const router = Router();

// GET /api/reports/profit-loss?from=&to=
router.get('/profit-loss', requireRole('owner'), asyncHandler(getProfitLoss));

// GET /api/reports/cash-flow?from=&to=
router.get('/cash-flow', requireRole('owner'), asyncHandler(getCashFlow));

// GET /api/reports/export?from=&to=&type=
router.get('/export', requireRole('owner'), asyncHandler(exportReport));

// GET /api/reports/barber/:id?from=&to=
router.get('/barber/:id', requireRole('owner', 'barber'), asyncHandler(getBarberReport));

export default router;
