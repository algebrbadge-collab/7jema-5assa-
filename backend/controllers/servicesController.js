import supabase from '../config/supabase.js';
import { logAudit } from '../utils/auditLog.js';
import { getActiveShopId } from '../middleware/auth.js';

// ─── List active services ─────────────────────────────────────────────────────
export async function listServices(req, res) {
  const { include_inactive, shop_id } = req.query;
  const isPublicCatalog = !req.user || req.user.role === 'customer';
  const targetShopId = isPublicCatalog
    ? (shop_id || '00000000-0000-0000-0000-000000000001')
    : req.user.shop_id;

  let query = supabase
    .from('services')
    .select(isPublicCatalog ? 'id, name, name_ar, price, duration_minutes' : '*')
    .order('name', { ascending: true });

  query = query.eq('shop_id', targetShopId);
  if (isPublicCatalog || include_inactive !== 'true') {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });

  return res.json({ success: true, data });
}

// ─── Create a service ─────────────────────────────────────────────────────────
export async function createService(req, res) {
  const { name, name_ar, price, description, duration_minutes } = req.body;
  const targetShopId = getActiveShopId(req);

  const finalName = name || name_ar || 'خدمة';
  const finalNameAr = name_ar || name || 'خدمة';

  const { data, error } = await supabase
    .from('services')
    .insert({
      shop_id: targetShopId,
      name: finalName,
      name_ar: finalNameAr,
      price: Number(price) || 0,
      description,
      duration_minutes: Number(duration_minutes) || 30,
      is_active: true
    })
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'services', recordId: data?.id, action: 'CREATE', newData: data });

  return res.status(201).json({ success: true, data });
}

// ─── Update a service ─────────────────────────────────────────────────────────
export async function updateService(req, res) {
  const { id } = req.params;
  const { name, name_ar, price, description, duration_minutes, is_active } = req.body;
  const shopId = getActiveShopId(req);

  const { data: existing, error: fetchError } = await supabase
    .from('services')
    .select('*')
    .eq('id', id)
    .eq('shop_id', shopId)
    .single();

  if (fetchError || !existing) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const updates = {};
  if (name !== undefined) updates.name = name;
  if (name_ar !== undefined) updates.name_ar = name_ar;
  if (price !== undefined) updates.price = Number(price);
  if (description !== undefined) updates.description = description;
  if (duration_minutes !== undefined) updates.duration_minutes = Number(duration_minutes);
  if (is_active !== undefined) updates.is_active = is_active;

  const { data, error } = await supabase
    .from('services')
    .update(updates)
    .eq('id', id)
    .eq('shop_id', shopId)
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'services', recordId: id, action: 'UPDATE', oldData: existing, newData: data });

  return res.json({ success: true, data });
}

// ─── Soft-delete a service ────────────────────────────────────────────────────
export async function deleteService(req, res) {
  const { id } = req.params;
  const shopId = getActiveShopId(req);

  const { data: existing, error: fetchError } = await supabase
    .from('services')
    .select('*')
    .eq('id', id)
    .eq('shop_id', shopId)
    .single();

  if (fetchError || !existing) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const { data, error } = await supabase
    .from('services')
    .update({ is_active: false })
    .eq('id', id)
    .eq('shop_id', shopId)
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'services', recordId: id, action: 'DELETE', oldData: existing });

  return res.json({ success: true, data, message: 'Service deactivated successfully' });
}
