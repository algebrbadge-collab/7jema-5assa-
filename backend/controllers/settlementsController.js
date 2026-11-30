import supabase from '../config/supabase.js';
import { sumDecimal, calculateOutstandingCommission } from '../utils/financialCalc.js';
import { logAudit } from '../utils/auditLog.js';
import { getActiveShopId } from '../middleware/auth.js';

// ─── List all settlements / barber balances ───────────────────────────────────
export async function listSettlements(req, res) {
    const shopId = getActiveShopId(req);
    if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  if (req.user?.role === 'customer') {
    return res.json({ success: true, data: [] });
  }

  // Fetch all active barbers
  let query = supabase
    .from('barbers')
    .select('*')
    .eq('shop_id', shopId)
    .order('name', { ascending: true });

  if (req.user?.role === 'barber' && req.user.barber_id) {
    query = query.eq('id', req.user.barber_id);
  }

  const { data: barbers, error: bErr } = await query;

  if (bErr) return res.status(500).json({ success: false, error: bErr.message });

  // For each barber, compute lifetime earned, paid, and outstanding balance
  const settlements = await Promise.all(
    (barbers || []).map(async (barber) => {
      const [txRes, payRes] = await Promise.all([
        supabase
          .from('transactions')
          .select('service_price_snapshot, commission_amount, is_void')
          .eq('shop_id', shopId)
          .eq('barber_id', barber.id)
          .eq('is_void', false),

        supabase
          .from('barber_payments')
          .select('*')
          .eq('shop_id', shopId)
          .eq('barber_id', barber.id)
          .eq('is_void', false)
          .order('payment_date', { ascending: false }),
      ]);

      const txs = txRes.data || [];
      const payments = payRes.data || [];

      const total_earned = sumDecimal(txs.map((t) => t.commission_amount));
      const total_paid   = sumDecimal(payments.map((p) => p.amount));
      const outstanding  = calculateOutstandingCommission(total_earned, total_paid);

      return {
        barber: {
          id: barber.id,
          name: barber.name,
          name_ar: barber.name_ar || barber.name,
          phone: barber.phone,
          commission_rate: barber.commission_rate,
          is_active: barber.is_active,
        },
        barber_id: barber.id,
        name: barber.name,
        name_ar: barber.name_ar || barber.name,
        commission_rate: barber.commission_rate,
        total_earned,
        total_commission: total_earned,
        total_paid,
        outstanding,
        outstanding_commission: outstanding,
        transaction_count: txs.length,
        payments,
      };
    })
  );

  return res.json({ success: true, data: settlements });
}

// ─── Record a payment to a barber ────────────────────────────────────────────
export async function createSettlement(req, res) {
  if (req.user && req.user.role !== 'owner' && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'غير مصرّح: تسجيل الدفعات متاح لمالك الصالون فقط' });
  }

  const { barber_id, amount, payment_method, payment_date, notes } = req.body;
  const idempotencyKey = req.get('Idempotency-Key');
  if (!idempotencyKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    return res.status(400).json({ success: false, error: 'معرّف العملية مطلوب ويجب أن يكون UUID صالحاً' });
  }
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return res.status(400).json({ success: false, error: 'مبلغ الدفعة يجب أن يكون رقماً موجباً' });
  }
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const todayStr = new Date().toISOString().slice(0, 10);
  const payDate = (payment_date || todayStr).slice(0, 10);
  const paymentMethod = payment_method === 'card' ? 'other' : (payment_method || 'cash');
  const { data, error } = await supabase.rpc('record_barber_payment', {
    p_shop_id: shopId,
    p_barber_id: barber_id,
    p_amount: Number(amount),
    p_payment_method: paymentMethod,
    p_payment_date: payDate,
    p_notes: notes ?? null,
    p_idempotency_key: idempotencyKey,
  }).maybeSingle();

  if (error?.code === '23503') return res.status(404).json({ success: false, error: 'الحلاق غير موجود أو غير نشط' });
  if (error?.code === '23514') return res.status(409).json({ success: false, error: 'مبلغ الدفعة يتجاوز المستحق الحالي' });
  if (error?.code === '22023') return res.status(409).json({ success: false, error: 'مفتاح العملية مستخدم مسبقاً لطلب مختلف' });
  if (error) return res.status(500).json({ success: false, error: error.message });
  if (!data) return res.status(500).json({ success: false, error: 'تعذر تسجيل الدفعة' });

  await logAudit({ table: 'barber_payments', recordId: data.id, action: 'CREATE', newData: data });

  return res.status(201).json({ success: true, data });
}

// ─── Void a payment ───────────────────────────────────────────────────────────
export async function voidSettlement(req, res) {
  const { id } = req.params;
  const { void_reason, reason } = req.body;
  const r = void_reason || reason || 'إلغاء دفعة';
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

  const { data, error } = await supabase
    .from('barber_payments')
    .update({ is_void: true, void_reason: r })
    .eq('id', id)
    .eq('shop_id', shopId)
    .select()
    .maybeSingle();

  if (error) return res.status(500).json({ success: false, error: error.message });
  if (!data) return res.status(404).json({ success: false, error: 'الدفعة غير موجودة' });

  return res.json({ success: true, data });
}

// ─── Get settlements for a specific barber ───────────────────────────────────
export async function getBarberSettlements(req, res) {
  const { id } = req.params;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  if (req.user?.role === 'barber' && req.user.barber_id !== id) {
    return res.status(403).json({ success: false, error: 'لا يمكنك الاطلاع على مستحقات حلاق آخر' });
  }

  const { data: barber } = await supabase
    .from('barbers')
    .select('*')
    .eq('id', id)
    .eq('shop_id', shopId)
    .maybeSingle();
  if (!barber) return res.status(404).json({ success: false, error: 'الحلاق غير موجود' });

  const [txRes, payRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('*')
      .eq('shop_id', shopId)
      .eq('barber_id', id)
      .eq('is_void', false),

    supabase
      .from('barber_payments')
      .select('*')
      .eq('shop_id', shopId)
      .eq('barber_id', id)
      .eq('is_void', false)
      .order('payment_date', { ascending: false }),
  ]);

  const txs = txRes.data || [];
  const payments = payRes.data || [];

  const total_earned = sumDecimal(txs.map((t) => t.commission_amount));
  const total_paid   = sumDecimal(payments.map((p) => p.amount));
  const outstanding  = calculateOutstandingCommission(total_earned, total_paid);

  return res.json({
    success: true,
    data: {
      barber,
      total_earned,
      total_paid,
      outstanding,
      transaction_count: txs.length,
      payments,
    },
  });
}
