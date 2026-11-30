import express from 'express';
import supabase from '../config/supabase.js';

const router = express.Router();
const SLUG_RE = /^[a-z0-9؀-ۿ-]{1,120}$/i;

// GET /api/public/shops/:slug — public storefront info used by the booking page
router.get('/shops/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').trim();
  if (!SLUG_RE.test(slug)) {
    return res.status(400).json({ success: false, error: 'رابط الصالون غير صالح' });
  }

  const { data, error } = await supabase
    .from('shops')
    .select('id, name, name_ar, slug, phone, address, working_hours, logo_url')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (error) return res.status(503).json({ success: false, error: 'الخدمة غير متاحة مؤقتاً' });
  if (!data) return res.status(404).json({ success: false, error: 'الصالون غير موجود أو غير نشط' });

  res.setHeader('Cache-Control', 'public, max-age=60');
  return res.json({ success: true, data });
});

export default router;
