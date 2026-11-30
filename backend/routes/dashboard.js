import express from 'express';
import { requireRole } from '../middleware/auth.js';
import {
  getOverview,
  getBarberSummary,
  getExpenseBreakdown,
  getChartData,
} from '../controllers/dashboardController.js';

const router = express.Router();

// GET /api/dashboard/overview?period=month
router.get('/overview', requireRole('owner', 'barber', 'customer'), getOverview);

// Support both /barber-summary and /barbers for flexibility
router.get('/barber-summary', requireRole('owner'), getBarberSummary);
router.get('/barbers', requireRole('owner'), getBarberSummary);

// Support both /expense-breakdown and /expenses for flexibility
router.get('/expense-breakdown', requireRole('owner'), getExpenseBreakdown);

// Support both /revenue-chart and /chart-data for flexibility
router.get('/revenue-chart', requireRole('owner'), getChartData);
router.get('/chart-data', requireRole('owner'), getChartData);

export default router;
