import express from 'express';
import supabase from '../config/supabase.js';
import { getActiveShopId, requireRole } from '../middleware/auth.js';

const router = express.Router();

// GET /api/settings
router.get('/', requireRole('owner'), async (req, res) => {
  try {
    const shopId = getActiveShopId(req);
    if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
    const { data, error } = await supabase.from('settings').select('*').eq('shop_id', shopId);
    if (error) return res.status(500).json({ success: false, error: error.message });
    return res.json({ success: true, data: data || [] });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/settings
router.post('/', requireRole('owner'), async (req, res) => {
  const { key, value, description } = req.body;
  if (!key) return res.status(400).json({ success: false, error: 'المفتاح مطلوب' });
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  try {
    const { data: existing } = await supabase.from('settings').select('*').eq('shop_id', shopId).eq('key', key).maybeSingle();
    if (existing) {
      const { data, error } = await supabase.from('settings').update({ value, description }).eq('shop_id', shopId).eq('key', key).select().single();
      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.json({ success: true, data });
    } else {
      const { data, error } = await supabase.from('settings').insert({ shop_id: shopId, key, value, description }).select().single();
      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.status(201).json({ success: true, data });
    }
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
