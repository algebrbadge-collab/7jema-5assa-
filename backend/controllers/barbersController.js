import supabase from '../config/supabase.js';
import { logAudit } from '../utils/auditLog.js';
import { getActiveShopId } from '../middleware/auth.js';

// ─── List all barbers ─────────────────────────────────────────────────────────
export async function listBarbers(req, res) {
  const { is_active, shop_id } = req.query;
  const isPublicCatalog = !req.user || req.user.role === 'customer';
  const targetShopId = isPublicCatalog
    ? (shop_id || '00000000-0000-0000-0000-000000000001')
    : req.user.shop_id;

  let query = supabase
    .from('barbers')
    .select(isPublicCatalog ? 'id, name, name_ar' : '*')
    .order('name', { ascending: true });

  query = query.eq('shop_id', targetShopId);
  if (isPublicCatalog) {
    query = query.eq('is_active', true);
  } else if (is_active !== undefined) {
    query = query.eq('is_active', is_active === 'true');
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });

  return res.json({ success: true, data });
}

// ─── Create a barber ──────────────────────────────────────────────────────────
export async function createBarber(req, res) {
  const { name, name_ar, phone, commission_rate, notes } = req.body;
  const targetShopId = getActiveShopId(req);
  if (!targetShopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const finalName = name || name_ar || 'حلاق';
  const finalNameAr = name_ar || name || 'حلاق';

  const { data, error } = await supabase
    .from('barbers')
    .insert({
      shop_id: targetShopId,
      name: finalName,
      name_ar: finalNameAr,
      phone,
      commission_rate: Number(commission_rate) || 50,
      notes,
      is_active: true
    })
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'barbers', recordId: data?.id, action: 'CREATE', newData: data });

  return res.status(201).json({ success: true, data });
}

// ─── Update a barber ──────────────────────────────────────────────────────────
export async function updateBarber(req, res) {
  const { id } = req.params;
  const { name, name_ar, phone, commission_rate, notes, is_active } = req.body;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  // Fetch current record for audit & commission history
  const { data: existing, error: fetchError } = await supabase
    .from('barbers')
    .select('*')
    .eq('id', id)
    .eq('shop_id', shopId)
    .single();

  if (fetchError || !existing) {
    return res.status(404).json({ success: false, error: 'Barber not found' });
  }

  const updates = {};
  if (name !== undefined) updates.name = name;
  if (name_ar !== undefined) updates.name_ar = name_ar;
  if (phone !== undefined) updates.phone = phone;
  if (commission_rate !== undefined) updates.commission_rate = Number(commission_rate);
  if (notes !== undefined) updates.notes = notes;
  if (is_active !== undefined) updates.is_active = is_active;

  const { data, error } = await supabase
    .from('barbers')
    .update(updates)
    .eq('id', id)
    .eq('shop_id', shopId)
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  // Log commission rate change to history table
  if (
    commission_rate !== undefined &&
    parseFloat(commission_rate) !== parseFloat(existing.commission_rate)
  ) {
    await supabase.from('commission_rate_history').insert({
      barber_id: id,
      old_rate: existing.commission_rate,
      new_rate: commission_rate,
      changed_at: new Date().toISOString(),
    });
  }

  await logAudit({
    table: 'barbers',
    recordId: id,
    action: 'UPDATE',
    oldData: existing,
    newData: data,
  });

  return res.json({ success: true, data });
}

// ─── Soft-delete a barber ─────────────────────────────────────────────────────
export async function deleteBarber(req, res) {
  const { id } = req.params;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const { data: existing, error: fetchError } = await supabase
    .from('barbers')
    .select('*')
    .eq('id', id)
    .eq('shop_id', shopId)
    .single();

  if (fetchError || !existing) {
    return res.status(404).json({ success: false, error: 'Barber not found' });
  }

  const { data, error } = await supabase
    .from('barbers')
    .update({ is_active: false })
    .eq('id', id)
    .eq('shop_id', shopId)
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'barbers', recordId: id, action: 'DELETE', oldData: existing });

  return res.json({ success: true, data, message: 'Barber deactivated successfully' });
}

// ─── Commission rate history for a barber ────────────────────────────────────
export async function getCommissionHistory(req, res) {
  const { id } = req.params;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const { data: barber } = await supabase
    .from('barbers')
    .select('id')
    .eq('id', id)
    .eq('shop_id', shopId)
    .maybeSingle();
  if (!barber) return res.status(404).json({ success: false, error: 'الحلاق غير موجود' });

  const { data, error } = await supabase
    .from('commission_rate_history')
    .select('*')
    .eq('barber_id', id)
    .order('changed_at', { ascending: false });

  if (error) return res.status(500).json({ success: false, error: error.message });

  return res.json({ success: true, data });
}

// ─── Transactions for a specific barber ──────────────────────────────────────
export async function getBarberTransactions(req, res) {
  const { id } = req.params;
  const { date_from, date_to, payment_status, limit = 50, offset = 0 } = req.query;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  if (req.user?.role === 'barber' && req.user.barber_id !== id) {
    return res.status(403).json({ success: false, error: 'لا يمكنك الاطلاع على معاملات حلاق آخر' });
  }

  let query = supabase
    .from('transactions')
    .select('*, services(id, name, name_ar)', { count: 'exact' })
    .eq('shop_id', shopId)
    .eq('barber_id', id)
    .eq('is_void', false)
    .order('transaction_date', { ascending: false })
    .range(Number(offset), Number(offset) + Number(limit) - 1);

  if (date_from) query = query.gte('transaction_date', date_from);
  if (date_to) query = query.lte('transaction_date', date_to);
  if (payment_status) query = query.eq('payment_status', payment_status);

  const { data, error, count } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });

  const normalized = (data || []).map((t) => ({
    ...t,
    price: t.service_price_snapshot || t.price || 0,
  }));

  return res.json({
    success: true,
    data: normalized,
    meta: { total: count, limit: Number(limit), offset: Number(offset) },
  });
}
