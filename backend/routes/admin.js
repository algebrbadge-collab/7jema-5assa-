import express from 'express';
import { body } from 'express-validator';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  getAdminOverview,
  listAccounts,
  getAccountDossier,
  banAccount,
  unbanAccount,
  forceLogoutAccount,
  updateAccountModeration,
  listSessions,
  revokeSessionById,
  listActivityLogs,
  listShops,
  suspendShop,
  activateShop,
  getPlatformDataExplorer,
  resetAccountPassword,
  enterShop,
  updateShopByAdmin,
} from '../controllers/adminController.js';

const router = express.Router();

// All routes strictly require Super Admin ('admin') role
router.use(authenticate, requireRole('admin'));

router.get('/overview', getAdminOverview);

// Accounts & Ban Control
router.get('/accounts', listAccounts);
router.get('/accounts/:id', getAccountDossier);
router.post(
  '/accounts/:id/ban',
  [
    body('reason').optional().isString().isLength({ max: 500 }),
    body('duration_hours').optional({ nullable: true }).isNumeric(),
  ],
  validate,
  banAccount
);
router.post('/accounts/:id/unban', unbanAccount);
router.post('/accounts/:id/force-logout', forceLogoutAccount);
router.patch(
  '/accounts/:id',
  [
    body('full_name').optional().isString().isLength({ max: 120 }),
    body('phone').optional({ nullable: true }).isString().isLength({ max: 30 }),
    body('email').optional().isString().isLength({ max: 254 }),
    body('is_verified').optional().isBoolean(),
    body('role').optional().isIn(['owner', 'barber', 'customer', 'admin']),
  ],
  validate,
  updateAccountModeration
);
router.post(
  '/accounts/:id/reset-password',
  [body('new_password').optional({ nullable: true }).isString().isLength({ max: 128 })],
  validate,
  resetAccountPassword
);

// Enter / Exit & Sessions
router.get('/sessions', listSessions);
router.post('/sessions/:sessionId/revoke', revokeSessionById);

// Customer & User Activity Logs
router.get('/activity', listActivityLogs);

// Shops & Platform Data
router.get('/shops', listShops);
router.post('/shops/:id/suspend', suspendShop);
router.post('/shops/:id/activate', activateShop);
router.post('/shops/:id/enter', enterShop);
router.patch('/shops/:id', updateShopByAdmin);
router.get('/data', getPlatformDataExplorer);

export default router;
