import { uploadReceipt } from '../utils/receiptStorage.js';
import supabase from '../config/supabase.js';
import { logAudit } from '../utils/auditLog.js';
import { toZonedTime, format } from 'date-fns-tz';
import { getActiveShopId } from '../middleware/auth.js';

const TZ = 'Africa/Tunis';

// ─── List expenses ────────────────────────────────────────────────────────────
export async function listExpenses(req, res) {
  if (req.user && req.user.role !== 'owner' && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'غير مصرّح: المصاريف مخصصة لمالك الصالون فقط' });
  }

  const { category_id, status, date_from, date_to, is_recurring, limit = 100, offset = 0 } = req.query;
  const targetShopId = getActiveShopId(req);
  if (!targetShopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  let query = supabase
    .from('expenses')
    .select('*, expense_categories(id, name, name_ar)', { count: 'exact' })
    .order('date_incurred', { ascending: false })
    .range(Number(offset), Number(offset) + Number(limit) - 1);

  query = query.eq('shop_id', targetShopId);
  if (category_id)  query = query.eq('category_id', category_id);
  if (status) {
    if (status === 'void') {
      query = query.eq('is_void', true);
    } else {
      query = query.eq('payment_status', status).eq('is_void', false);
    }
  }
  if (date_from)    query = query.gte('date_incurred', date_from.slice(0, 10));
  if (date_to)      query = query.lte('date_incurred', date_to.slice(0, 10));
  if (is_recurring !== undefined) query = query.eq('is_recurring', is_recurring === 'true');

  const { data, error, count } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });

  // Map fields for frontend compatibility
  const normalized = (data || []).map(e => ({
    ...e,
    expense_date: e.date_incurred,
    status: e.is_void ? 'void' : (e.payment_status === 'paid' ? 'paid' : 'pending'),
  }));

  return res.json({
    success: true,
    data: normalized,
    meta: { total: count, limit: Number(limit), offset: Number(offset) },
  });
}

// ─── Create an expense ────────────────────────────────────────────────────────
export async function createExpense(req, res) {
  const {
    category_id,
    description,
    amount,
    date_incurred,
    expense_date,
    payment_status,
    payment_method,
    is_recurring,
    recurring_frequency,
    recurrence_interval,
    notes,
  } = req.body;

  const receiptUrl = req.file ? await uploadReceipt(req.file, getActiveShopId(req)) : null;
  const todayStr = new Date().toISOString().slice(0, 10);
  const resolvedDate = (date_incurred || expense_date || todayStr).slice(0, 10);
  const isPaid = payment_status === 'paid';
  const method = payment_method || (isPaid ? 'cash' : null);

  const targetShopId = getActiveShopId(req);
  if (!targetShopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  if (!category_id) return res.status(400).json({ success: false, error: 'تصنيف المصروف مطلوب' });

  const { data: category } = await supabase
    .from('expense_categories')
    .select('id')
    .eq('id', category_id)
    .eq('shop_id', targetShopId)
    .eq('is_active', true)
    .maybeSingle();
  if (!category) return res.status(400).json({ success: false, error: 'تصنيف المصروف غير صالح' });

  const payload = {
    shop_id:              targetShopId,
    category_id:          category_id ?? null,
    description,
    amount:               Number(amount) || 0,
    date_incurred:        resolvedDate,
    payment_date:         isPaid ? resolvedDate : null,
    payment_status:       isPaid ? 'paid' : 'unpaid',
    payment_method:       method === 'card' ? 'other' : method,
    is_recurring:         Boolean(is_recurring),
    recurring_frequency:  is_recurring ? (recurring_frequency || recurrence_interval || 'monthly') : null,
    receipt_url:          receiptUrl,
    notes:                notes ?? null,
    is_void:              false,
  };

  const { data, error } = await supabase
    .from('expenses')
    .insert(payload)
    .select('*, expense_categories(id, name, name_ar)')
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'expenses', recordId: data.id, action: 'CREATE', newData: data });

  return res.status(201).json({ success: true, data });
}

// ─── Update an expense ────────────────────────────────────────────────────────
export async function updateExpense(req, res) {
  const { id } = req.params;
  const { category_id, description, amount, date_incurred, payment_method, notes } = req.body;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  if (category_id !== undefined) {
    const { data: category } = await supabase
      .from('expense_categories')
      .select('id')
      .eq('id', category_id)
      .eq('shop_id', shopId)
      .eq('is_active', true)
      .maybeSingle();
    if (!category) return res.status(400).json({ success: false, error: 'تصنيف المصروف غير صالح' });
  }

  const updates = {};
  if (category_id    !== undefined) updates.category_id    = category_id;
  if (description    !== undefined) updates.description    = description;
  if (amount         !== undefined) updates.amount         = Number(amount);
  if (date_incurred  !== undefined) updates.date_incurred  = date_incurred.slice(0, 10);
  if (payment_method !== undefined) updates.payment_method = payment_method;
  if (notes          !== undefined) updates.notes          = notes;
  if (req.file) updates.receipt_url = await uploadReceipt(req.file, getActiveShopId(req));

  const { data, error } = await supabase
    .from('expenses')
    .update(updates)
    .eq('id', id)
    .eq('shop_id', shopId)
    .select('*, expense_categories(id, name, name_ar)')
    .maybeSingle();

  if (error) return res.status(500).json({ success: false, error: error.message });
  if (!data) return res.status(404).json({ success: false, error: 'المصروف غير موجود' });

  return res.json({ success: true, data });
}

// ─── Mark an expense as paid ──────────────────────────────────────────────────
export async function markExpensePaid(req, res) {
  const { id } = req.params;
  const { payment_method } = req.body;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  const todayStr = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('expenses')
    .update({
      payment_status: 'paid',
      payment_date:   todayStr,
      payment_method: payment_method || 'cash',
    })
    .eq('id', id)
    .eq('shop_id', shopId)
    .select('*, expense_categories(id, name, name_ar)')
    .maybeSingle();

  if (error) return res.status(500).json({ success: false, error: error.message });
  if (!data) return res.status(404).json({ success: false, error: 'المصروف غير موجود' });

  return res.json({ success: true, data });
}

// ─── Void an expense ──────────────────────────────────────────────────────────
export async function voidExpense(req, res) {
  const { id } = req.params;
  const { void_reason, reason } = req.body;
  const r = void_reason || reason || 'إلغاء مصروف';
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const { data, error } = await supabase
    .from('expenses')
    .update({ is_void: true, void_reason: r })
    .eq('id', id)
    .eq('shop_id', shopId)
    .select()
    .maybeSingle();

  if (error) return res.status(500).json({ success: false, error: error.message });
  if (!data) return res.status(404).json({ success: false, error: 'المصروف غير موجود' });

  return res.json({ success: true, data });
}

// ─── List expense categories ──────────────────────────────────────────────────
export async function listCategories(req, res) {
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  const { data, error } = await supabase
    .from('expense_categories')
    .select('*')
    .eq('is_active', true)
    .eq('shop_id', shopId)
    .order('name_ar', { ascending: true });

  if (error) return res.status(500).json({ success: false, error: error.message });

  return res.json({ success: true, data: data || [] });
}

// ─── Create a category ────────────────────────────────────────────────────────
export async function createCategory(req, res) {
  const { name, name_ar, color } = req.body;
  const finalName = name || name_ar || 'فئة جديدة';
  const finalNameAr = name_ar || name || 'فئة جديدة';
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const { data, error } = await supabase
    .from('expense_categories')
    .insert({
      name: finalName,
      name_ar: finalNameAr,
      shop_id: shopId,
      is_default: false,
      is_active: true,
    })
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  return res.status(201).json({ success: true, data });
}

// ─── Generate recurring expenses ──────────────────────────────────────────────
export async function generateRecurringExpenses(req, res) {
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  // Query recurring template expenses
  const { data: templates } = await supabase
    .from('expenses')
    .select('*')
    .eq('is_recurring', true)
    .eq('is_void', false)
    .eq('shop_id', shopId);

  const todayStr = new Date().toISOString().slice(0, 10);
  const thisMonthPrefix = todayStr.slice(0, 7);
  let createdCount = 0;

  for (const t of (templates || [])) {
    // Check if an expense for this month already exists with this description
    const { data: existing } = await supabase
      .from('expenses')
      .select('id')
      .eq('description', t.description)
      .eq('recurring_parent_id', t.id)
      .eq('shop_id', shopId)
      .gte('date_incurred', `${thisMonthPrefix}-01`)
      .lte('date_incurred', `${thisMonthPrefix}-31`)
      .limit(1);

    if (!existing || existing.length === 0) {
      await supabase.from('expenses').insert({
        shop_id: shopId,
        category_id: t.category_id,
        description: t.description,
        amount: t.amount,
        date_incurred: todayStr,
        payment_status: 'unpaid',
        payment_method: null,
        is_recurring: false,
        recurring_parent_id: t.id,
        is_void: false,
        notes: `توليد دوري آلي لشهر ${thisMonthPrefix}`
      });
      createdCount++;
    }
  }

  return res.json({
    success: true,
    message: `تم توليد ${createdCount} من المصاريف الدورية بنجاح`,
    data: { created: createdCount }
  });
}
