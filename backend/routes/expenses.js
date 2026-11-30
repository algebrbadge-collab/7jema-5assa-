import { Router } from 'express';
import { body } from 'express-validator';
import multer from 'multer';
import path from 'path';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import {
  listExpenses,
  createExpense,
  updateExpense,
  markExpensePaid,
  voidExpense,
  listCategories,
  createCategory,
  generateRecurringExpenses,
} from '../controllers/expensesController.js';

// Receipts are kept in memory and streamed to Supabase Storage (see utils/receiptStorage.js)
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf|webp/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase()) ||
               allowed.test(file.mimetype);
    if (ok) return cb(null, true);
    cb(new Error('نوع الملف غير مدعوم'));
  },
});

const router = Router();
router.use(requireRole('owner'));

// Categories
router.get('/categories', asyncHandler(listCategories));
router.post(
  '/categories',
  [
    body('name').trim().notEmpty().withMessage('اسم الفئة مطلوب'),
  ],
  validate,
  asyncHandler(createCategory)
);

// Recurring generator
router.post('/generate-recurring', asyncHandler(generateRecurringExpenses));

// List expenses
router.get('/', asyncHandler(listExpenses));

// Create expense
router.post(
  '/',
  upload.single('receipt'),
  [
    body('description').trim().notEmpty().withMessage('وصف المصروف مطلوب'),
    body('amount').notEmpty().withMessage('مبلغ المصروف مطلوب'),
  ],
  validate,
  asyncHandler(createExpense)
);

// Update expense
router.put('/:id', upload.single('receipt'), asyncHandler(updateExpense));

// Mark paid (PUT and PATCH)
router.put('/:id/mark-paid', asyncHandler(markExpensePaid));
router.patch('/:id/mark-paid', asyncHandler(markExpensePaid));

// Void expense (PUT and PATCH)
const handleVoidExpense = asyncHandler(async (req, res, next) => {
  if (!req.body.void_reason && req.body.reason) {
    req.body.void_reason = req.body.reason;
  }
  return voidExpense(req, res, next);
});

router.put('/:id/void', handleVoidExpense);
router.patch('/:id/void', handleVoidExpense);

export default router;
