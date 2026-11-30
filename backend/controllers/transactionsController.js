import supabase from '../config/supabase.js';
import { calculateCommission, sumDecimal } from '../utils/financialCalc.js';
import { logAudit } from '../utils/auditLog.js';
import { toZonedTime, format } from 'date-fns-tz';
import { getActiveShopId } from '../middleware/auth.js';

const TZ = 'Africa/Tunis';

// ─── List transactions ────────────────────────────────────────────────────────
export async function listTransactions(req, res) {
  if (req.user?.role === 'customer') {
    return res.json({ success: true, data: [], meta: { total: 0, limit: 50, offset: 0 } });
  }

  const { barber_id, date_from, date_to, payment_status, limit = 50, offset = 0 } = req.query;
  const targetShopId = getActiveShopId(req);
  if (!targetShopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  let query = supabase
    .from('transactions')
    .select(
      `*, barbers(id, name, name_ar), services(id, name, name_ar)`,
      { count: 'exact' }
    )
    .order('transaction_date', { ascending: false })
    .range(Number(offset), Number(offset) + Number(limit) - 1);

  query = query.eq('shop_id', targetShopId);

  // If barber is logged in, force filter to their own transactions only
  if (req.user?.role === 'barber' && req.user.barber_id) {
    query = query.eq('barber_id', req.user.barber_id);
  } else if (barber_id) {
    query = query.eq('barber_id', barber_id);
  }
  if (req.user?.role === 'barber' && !req.user.barber_id) {
    return res.status(403).json({ success: false, error: 'لا يوجد ملف حلاق مرتبط بهذا الحساب' });
  }
  if (date_from)  query = query.gte('transaction_date', date_from);
  if (date_to)    query = query.lte('transaction_date', date_to);
  if (payment_status) query = query.eq('payment_status', payment_status);

  const { data, error, count } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });

  // Map service_price_snapshot to price for compatibility
  const normalized = (data || []).map(t => ({
    ...t,
    price: t.service_price_snapshot || t.price || 0,
  }));

  return res.json({
    success: true,
    data: normalized,
    meta: { total: count, limit: Number(limit), offset: Number(offset) },
  });
}

// ─── Create a transaction ─────────────────────────────────────────────────────
export async function createTransaction(req, res) {
  const {
    barber_id,
    service_id,
    custom_price,     // override service price if provided
    service_price,    // alias
    price: reqPrice,  // alias
    service_name,
    service_name_snapshot,
    payment_method,   // cash | bank_transfer | transfer | other
    payment_status,   // paid | unpaid | pending
    amount_collected,
    notes,
    transaction_date, // ISO string; defaults to now in Tunis TZ
  } = req.body;
  const idempotencyKey = req.get('Idempotency-Key');
  if (!idempotencyKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    return res.status(400).json({ success: false, error: 'معرّف العملية مطلوب ويجب أن يكون UUID صالحاً' });
  }
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  if (req.user?.role === 'barber' && req.user.barber_id !== barber_id) {
    return res.status(403).json({ success: false, error: 'لا يمكنك تسجيل معاملة لحلاق آخر' });
  }

  const { data: priorTransaction } = await supabase
    .from('transactions')
    .select('*')
    .eq('shop_id', shopId)
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();
  if (priorTransaction) {
    return res.status(200).json({ success: true, data: { ...priorTransaction, price: priorTransaction.service_price_snapshot } });
  }

  // 1. Fetch barber (need current commission_rate)
  const { data: barber, error: barberErr } = await supabase
    .from('barbers')
    .select('id, name, name_ar, commission_rate, is_active')
    .eq('id', barber_id)
    .eq('shop_id', shopId)
    .single();

  if (barberErr || !barber) {
    return res.status(404).json({ success: false, error: 'الحلاق غير موجود' });
  }
  if (!barber.is_active) {
    return res.status(400).json({ success: false, error: 'الحلاق غير نشط' });
  }

  // 2. Fetch service if valid UUID / id provided
  let fetchedServicePrice = null;
  let resolvedServiceName = service_name || service_name_snapshot || null;

  if (service_id) {
    const { data: service } = await supabase
      .from('services')
      .select('id, name, name_ar, price, is_active')
      .eq('id', service_id)
      .eq('shop_id', shopId)
      .single();

    if (!service || !service.is_active) {
      return res.status(404).json({ success: false, error: 'الخدمة غير موجودة أو غير نشطة' });
    }
    fetchedServicePrice = service.price;
    resolvedServiceName = resolvedServiceName || service.name_ar || service.name;
  }

  // 3. Determine final price: custom_price / service_price overrides catalog price
  const finalPrice = custom_price ?? service_price ?? reqPrice ?? fetchedServicePrice;
  if (finalPrice == null) {
    return res.status(400).json({ success: false, error: 'يجب توفير سعر الخدمة' });
  }
  if (!Number.isFinite(Number(finalPrice)) || Number(finalPrice) <= 0) {
    return res.status(400).json({ success: false, error: 'سعر الخدمة يجب أن يكون رقماً موجباً' });
  }

  // 4. Financial calculation using decimal.js
  //    commission_amount = price × commission_rate / 100  (3 d.p.)
  //    shop_share        = price − commission_amount       (3 d.p.)
  const { commission_amount, shop_share } = calculateCommission(
    finalPrice,
    barber.commission_rate
  );

  console.log(
    `[Transaction] Barber: ${barber.name} | Price: ${finalPrice} TND | ` +
    `Rate: ${barber.commission_rate}% | Commission: ${commission_amount} TND | Shop: ${shop_share} TND`
  );

  // 5. Resolve transaction date in Africa/Tunis timezone
  const now = new Date();
  const tunisNow = toZonedTime(now, TZ);
  const resolvedDate = transaction_date
    ? transaction_date
    : format(tunisNow, "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ });

  // Map payment method safely
  let normMethod = 'cash';
  if (payment_method === 'bank_transfer' || payment_method === 'transfer') normMethod = 'bank_transfer';
  else if (payment_method === 'card' || payment_method === 'other') normMethod = 'other';

  const normalizedStatus = ['paid', 'partial', 'unpaid'].includes(payment_status) ? payment_status : 'paid';
  const resolvedCollected = normalizedStatus === 'paid'
    ? (amount_collected != null ? Number(amount_collected) : Number(finalPrice))
    : normalizedStatus === 'partial' ? Number(amount_collected || 0) : 0;
  if (!Number.isFinite(resolvedCollected) || resolvedCollected < 0 || resolvedCollected > Number(finalPrice)) {
    return res.status(400).json({ success: false, error: 'المبلغ المقبوض غير صالح' });
  }

  // 6. Insert transaction with snapshot of commission_rate at time of service
  const { data, error } = await supabase
    .from('transactions')
    .insert({
      shop_id:               shopId,
      idempotency_key:       idempotencyKey,
      barber_id,
      service_id:            service_id && service_id.length > 10 ? service_id : null,
      service_name_snapshot: resolvedServiceName || 'خدمة حلاقة',
      service_price_snapshot: Number(finalPrice),
      commission_rate_snapshot: Number(barber.commission_rate), // snapshot
      commission_amount:     Number(commission_amount),
      shop_share:            Number(shop_share),
      payment_method:        normMethod,
      payment_status:        normalizedStatus,
      amount_collected:      resolvedCollected,
      is_void:               false,
      notes:                 notes ?? null,
      transaction_date:      resolvedDate,
    })
    .select('*, barbers(id, name, name_ar)')
    .single();

  if (error?.code === '23505') {
    const { data: duplicate } = await supabase
      .from('transactions')
      .select('*')
      .eq('shop_id', shopId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (duplicate) return res.status(200).json({ success: true, data: { ...duplicate, price: duplicate.service_price_snapshot } });
    return res.status(409).json({ success: false, error: 'تم تسجيل هذه العملية أو تعارضت مع عملية أخرى' });
  }
  if (error) return res.status(500).json({ success: false, error: error.message });

  await logAudit({ table: 'transactions', recordId: data.id, action: 'CREATE', newData: data });

  // Add price alias for frontend compatibility
  const responseData = {
    ...data,
    price: data.service_price_snapshot,
  };

  return res.status(201).json({ success: true, data: responseData });
}

// ─── Void a transaction ───────────────────────────────────────────────────────
export async function voidTransaction(req, res) {
  const { id } = req.params;
  const { void_reason } = req.body;

  if (!void_reason || !void_reason.trim()) {
    return res.status(400).json({ success: false, error: 'سبب الإلغاء مطلوب' });
  }

  const { data: existing, error: fetchError } = await supabase
    .from('transactions')
    .select('*')
    .eq('id', id)
    .eq('shop_id', getActiveShopId(req))
    .single();

  if (fetchError || !existing) {
    return res.status(404).json({ success: false, error: 'المعاملة غير موجودة' });
  }
  if (existing.is_void) {
    return res.status(400).json({ success: false, error: 'المعاملة ملغاة بالفعل' });
  }

  const { data, error } = await supabase
    .from('transactions')
    .update({ is_void: true, void_reason: void_reason.trim(), voided_at: new Date().toISOString() })
    .eq('id', id)
    .eq('shop_id', getActiveShopId(req))
    .select()
    .single();

  if (error) return res.status(500).json({ success: false, error: error.message });

  console.log(`[Transaction] VOID id=${id} reason="${void_reason}"`);

  await logAudit({
    table: 'transactions',
    recordId: id,
    action: 'VOID',
    oldData: existing,
    newData: data,
    note: void_reason,
  });

  return res.json({ success: true, data, message: 'تم إلغاء المعاملة بنجاح' });
}

// ─── Summary for a period ─────────────────────────────────────────────────────
export async function getTransactionSummary(req, res) {
  const { date_from, date_to, barber_id } = req.query;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  let query = supabase
    .from('transactions')
    .select('service_price_snapshot, commission_amount, shop_share, payment_method, payment_status, is_void')
    .eq('shop_id', shopId)
    .eq('is_void', false);

  if (date_from)  query = query.gte('transaction_date', date_from);
  if (date_to)    query = query.lte('transaction_date', date_to);
  if (req.user?.role === 'barber') {
    if (!req.user.barber_id) return res.status(403).json({ success: false, error: 'لا يوجد ملف حلاق مرتبط بهذا الحساب' });
    query = query.eq('barber_id', req.user.barber_id);
  } else if (barber_id) {
    query = query.eq('barber_id', barber_id);
  }

  const { data, error } = await query;
  if (error) return res.status(500).json({ success: false, error: error.message });

  const total_revenue           = sumDecimal((data || []).map((t) => t.service_price_snapshot || t.price || 0));
  const total_commission_earned = sumDecimal((data || []).map((t) => t.commission_amount));
  const total_shop_share        = sumDecimal((data || []).map((t) => t.shop_share));
  const paid_count              = (data || []).filter((t) => t.payment_status === 'paid').length;
  const pending_count           = (data || []).filter((t) => t.payment_status !== 'paid').length;

  return res.json({
    success: true,
    data: {
      total_revenue,
      total_commission_earned,
      total_shop_share,
      transaction_count: (data || []).length,
      paid_count,
      pending_count,
      date_from: date_from ?? null,
      date_to:   date_to   ?? null,
    },
  });
}
