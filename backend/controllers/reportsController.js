import supabase from '../config/supabase.js';
import {
  sumDecimal,
  subtractDecimal,
  calculateNetProfit,
  calculateOutstandingCommission,
} from '../utils/financialCalc.js';
import { getActiveShopId } from '../middleware/auth.js';

// ─── GET /api/reports/profit-loss ────────────────────────────────────────────
export async function getProfitLoss(req, res) {
  if (req.user && req.user.role !== 'owner' && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'غير مصرّح: التقارير المالية مخصصة لمالك الصالون فقط' });
  }

  const { from, to } = req.query;
  const targetShopId = getActiveShopId(req);
  if (!targetShopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  const now = new Date();
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const defaultTo = now.toISOString();

  const startDate = from || defaultFrom;
  const endDate = to || defaultTo;

  let txQuery = supabase
    .from('transactions')
    .select('service_price_snapshot, commission_amount, shop_share, payment_method, is_void, barbers(name, name_ar)')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('transaction_date', startDate)
    .lte('transaction_date', endDate);

  let expQuery = supabase
    .from('expenses')
    .select('amount, payment_status, is_void, expense_categories(id, name, name_ar)')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('date_incurred', startDate.slice(0, 10))
    .lte('date_incurred', endDate.slice(0, 10));

  const [txRes, expRes] = await Promise.all([txQuery, expQuery]);

  const txRows  = txRes.data  ?? [];
  const expRows = expRes.data ?? [];

  const total_revenue           = sumDecimal(txRows.map((t) => t.service_price_snapshot || t.price || 0));
  const total_commission        = sumDecimal(txRows.map((t) => t.commission_amount));
  const shop_gross_share        = sumDecimal(txRows.map((t) => t.shop_share));

  // Expense grouping by category
  const expByCategory = {};
  for (const row of expRows) {
    const catName = row.expense_categories?.name_ar || row.expense_categories?.name || 'مصاريف أخرى';
    const catId = row.expense_categories?.id || 'other';
    if (!expByCategory[catId]) {
      expByCategory[catId] = { category_id: catId, category_name: catName, amount: 0 };
    }
    expByCategory[catId].amount = sumDecimal([expByCategory[catId].amount, row.amount]);
  }
  const total_expenses = sumDecimal(expRows.map((e) => e.amount));
  const net_operating_profit = calculateNetProfit(shop_gross_share, total_expenses);

  return res.json({
    success: true,
    data: {
      period: { from: startDate, to: endDate },
      total_revenue,
      total_commission,
      shop_gross_share,
      total_expenses,
      net_operating_profit,
      expenses_breakdown: Object.values(expByCategory),
      transaction_count: txRows.length,
      expense_count: expRows.length,
    }
  });
}

// ─── GET /api/reports/cash-flow ──────────────────────────────────────────────
export async function getCashFlow(req, res) {
  if (req.user && req.user.role !== 'owner' && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'غير مصرّح: التقارير المالية مخصصة لمالك الصالون فقط' });
  }

  const { from, to } = req.query;
  const targetShopId = getActiveShopId(req);
  if (!targetShopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  const now = new Date();
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const defaultTo = now.toISOString();

  const startDate = from || defaultFrom;
  const endDate = to || defaultTo;

  let txQuery = supabase
    .from('transactions')
    .select('service_price_snapshot, payment_method, payment_status, is_void')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('transaction_date', startDate)
    .lte('transaction_date', endDate);

  let expQuery = supabase
    .from('expenses')
    .select('amount, payment_method, payment_status, is_void')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .eq('payment_status', 'paid')
    .gte('date_incurred', startDate.slice(0, 10))
    .lte('date_incurred', endDate.slice(0, 10));

  let payQuery = supabase
    .from('barber_payments')
    .select('amount, payment_method, is_void')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('payment_date', startDate.slice(0, 10))
    .lte('payment_date', endDate.slice(0, 10));

  const [txRes, expRes, payRes] = await Promise.all([txQuery, expQuery, payQuery]);

  const txRows  = txRes.data  ?? [];
  const expRows = expRes.data ?? [];
  const payRows = payRes.data ?? [];

  const paidTxs = txRows.filter((t) => t.payment_status === 'paid');
  const cashCollected = sumDecimal(
    paidTxs.filter((t) => t.payment_method === 'cash').map((t) => t.service_price_snapshot || t.price || 0)
  );
  const nonCashCollected = sumDecimal(
    paidTxs.filter((t) => t.payment_method !== 'cash').map((t) => t.service_price_snapshot || t.price || 0)
  );
  const total_collected = sumDecimal([cashCollected, nonCashCollected]);

  const barber_payments = sumDecimal(payRows.map((p) => p.amount));
  const expenses_paid   = sumDecimal(expRows.map((e) => e.amount));
  const total_cash_out  = sumDecimal([barber_payments, expenses_paid]);

  const net_cash_flow   = subtractDecimal(total_collected, total_cash_out);

  return res.json({
    success: true,
    data: {
      period: { from: startDate, to: endDate },
      cash_in: {
        total_collected,
        cash_collected: cashCollected,
        non_cash_collected: nonCashCollected,
      },
      cash_out: {
        barber_payments,
        expenses_paid,
        total_cash_out,
      },
      net_cash_flow,
    }
  });
}

// ─── GET /api/reports/barber/:id ─────────────────────────────────────────────
export async function getBarberReport(req, res) {
  const { id } = req.params;
  const shopId = getActiveShopId(req);
  if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  if (req.user?.role === 'barber' && req.user.barber_id !== id) {
    return res.status(403).json({ success: false, error: 'غير مصرّح: لا يمكنك الاطلاع على تقارير حلاقين آخرين' });
  }
  if (req.user?.role === 'customer') {
    return res.status(403).json({ success: false, error: 'غير مصرّح للزبائن' });
  }

  const { from, to } = req.query;

  const { data: barber } = await supabase
    .from('barbers')
    .select('*')
    .eq('id', id)
    .eq('shop_id', shopId)
    .maybeSingle();
  if (!barber) return res.status(404).json({ success: false, error: 'الحلاق غير موجود' });

  let txQuery = supabase.from('transactions').select('*').eq('shop_id', shopId).eq('barber_id', id).eq('is_void', false);
  let payQuery = supabase.from('barber_payments').select('*').eq('shop_id', shopId).eq('barber_id', id).eq('is_void', false);

  if (from) {
    txQuery = txQuery.gte('transaction_date', from);
    payQuery = payQuery.gte('payment_date', from.slice(0, 10));
  }
  if (to) {
    txQuery = txQuery.lte('transaction_date', to);
    payQuery = payQuery.lte('payment_date', to.slice(0, 10));
  }

  const [txRes, payRes] = await Promise.all([txQuery, payQuery]);
  const txs = txRes.data || [];
  const payments = payRes.data || [];

  const total_revenue    = sumDecimal(txs.map((t) => t.service_price_snapshot || t.price));
  const total_commission = sumDecimal(txs.map((t) => t.commission_amount));
  const total_paid       = sumDecimal(payments.map((p) => p.amount));
  const outstanding      = calculateOutstandingCommission(total_commission, total_paid);

  return res.json({
    success: true,
    data: {
      barber,
      total_revenue,
      total_commission,
      total_paid,
      outstanding,
      transaction_count: txs.length,
      transactions: txs,
      payments,
    }
  });
}

// ─── GET /api/reports/export ─────────────────────────────────────────────────
export async function exportReport(req, res) {
  return getProfitLoss(req, res);
}
