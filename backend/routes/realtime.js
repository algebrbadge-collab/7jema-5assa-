import express from 'express';
import supabase from '../config/supabase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { realtimeHub } from '../realtime/hub.js';

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/realtime/stream — authenticated, tenant-scoped event stream (SSE)
router.get('/stream', authenticate, (req, res) => {
  if (req.user?.role === 'admin') {
    return realtimeHub.subscribeAdmin(req, res, { user: req.user });
  }
  const shopId = req.user?.shop_id;
  if (!shopId) {
    return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  }
  realtimeHub.subscribe(req, res, { shopId, user: req.user });
});

// GET /api/realtime/admin-stream — Super Admin global SSE stream
router.get('/admin-stream', authenticate, requireRole('admin'), (req, res) => {
  realtimeHub.subscribeAdmin(req, res, { user: req.user });
});

// GET /api/realtime/public/:shopId — anonymous availability signals for the booking page
router.get('/public/:shopId', async (req, res) => {
  const { shopId } = req.params;
  if (!UUID_RE.test(shopId)) {
    return res.status(400).json({ success: false, error: 'معرّف الصالون غير صالح' });
  }
  const { data: shop, error } = await supabase
    .from('shops')
    .select('id')
    .eq('id', shopId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) return res.status(503).json({ success: false, error: 'الخدمة غير متاحة مؤقتاً' });
  if (!shop) return res.status(404).json({ success: false, error: 'الصالون غير موجود' });
  realtimeHub.subscribe(req, res, { shopId, isPublic: true });
});

// GET /api/realtime/stats — owner/admin diagnostics
router.get('/stats', authenticate, (req, res) => {
  if (!['owner', 'admin'].includes(req.user.role)) return res.status(403).json({ success: false, error: 'غير مسموح' });
  return res.json({ success: true, data: realtimeHub.stats() });
});

export default router;
