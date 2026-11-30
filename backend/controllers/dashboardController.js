import supabase from '../config/supabase.js';
import {
  sumDecimal,
  subtractDecimal,
  calculateOutstandingCommission,
  calculateNetProfit,
} from '../utils/financialCalc.js';
import { toZonedTime, format } from 'date-fns-tz';
import {
  startOfDay, endOfDay,
  startOfWeek, endOfWeek,
  startOfMonth, endOfMonth,
  startOfYear, endOfYear,
} from 'date-fns';
import { getActiveShopId } from '../middleware/auth.js';

const TZ = 'Africa/Tunis';

function getPeriodBounds(periodKey) {
  const now = toZonedTime(new Date(), TZ);

  const bounds = {
    today: {
      from: format(startOfDay(now), "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
      to:   format(endOfDay(now),   "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
    },
    week: {
      from: format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
      to:   format(endOfWeek(now,   { weekStartsOn: 1 }), "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
    },
    month: {
      from: format(startOfMonth(now), "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
      to:   format(endOfMonth(now),   "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
    },
    year: {
      from: format(startOfYear(now), "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
      to:   format(endOfYear(now),   "yyyy-MM-dd'T'HH:mm:ssxxx", { timeZone: TZ }),
    },
  };

  return bounds[periodKey] ?? null;
}

// ─── Owner KPIs ──────────────────────────────────────────────────────────────
async function fetchKPIsForRange(from, to, shopId) {
  let txQuery = supabase
    .from('transactions')
    .select('service_price_snapshot, commission_amount, shop_share, payment_status, is_void')
    .eq('shop_id', shopId)
    .eq('is_void', false)
    .gte('transaction_date', from)
    .lte('transaction_date', to);

  let expQuery = supabase
    .from('expenses')
    .select('amount, payment_status, is_void')
    .eq('shop_id', shopId)
    .eq('is_void', false)
    .gte('date_incurred', from.slice(0, 10))
    .lte('date_incurred', to.slice(0, 10));

  let settleQuery = supabase
    .from('barber_payments')
    .select('amount, is_void')
    .eq('shop_id', shopId)
    .eq('is_void', false)
    .gte('payment_date', from.slice(0, 10))
    .lte('payment_date', to.slice(0, 10));

  const [txRes, expRes, settleRes] = await Promise.all([txQuery, expQuery, settleQuery]);

  const txRows      = txRes.data      ?? [];
  const expRows     = expRes.data     ?? [];
  const settleRows  = settleRes.data  ?? [];

  const total_revenue             = sumDecimal(txRows.map((t) => t.service_price_snapshot || t.price || 0));
  const total_commission_earned   = sumDecimal(txRows.map((t) => t.commission_amount));
  const shop_gross_share          = sumDecimal(txRows.map((t) => t.shop_share));
  const total_collected           = sumDecimal(
    txRows.filter((t) => t.payment_status === 'paid').map((t) => t.service_price_snapshot || t.price || 0)
  );

  const total_expenses_incurred   = sumDecimal(expRows.map((e) => e.amount));
  const total_expenses_paid       = sumDecimal(
    expRows.filter((e) => e.payment_status === 'paid' || e.status === 'paid').map((e) => e.amount)
  );
  const outstanding_expenses      = subtractDecimal(total_expenses_incurred, total_expenses_paid);

  const total_paid_to_barbers     = sumDecimal(settleRows.map((s) => s.amount));

  // net = shopGrossShare − totalExpensesIncurred
  const net_operating_profit      = calculateNetProfit(shop_gross_share, total_expenses_incurred);

  const outstanding_barber_commissions = calculateOutstandingCommission(
    total_commission_earned,
    total_paid_to_barbers
  );

  return {
    total_revenue,
    total_commission_earned,
    shop_gross_share,
    total_expenses_incurred,
    total_expenses_paid,
    net_operating_profit,
    total_collected,
    total_paid_to_barbers,
    outstanding_barber_commissions,
    outstanding_expenses,
    transaction_count: txRows.length,
    expense_count:     expRows.length,
  };
}

// ─── Barber Specific KPIs ────────────────────────────────────────────────────
async function fetchBarberKPIsForRange(from, to, shopId, barberId) {
  let txQuery = supabase
    .from('transactions')
    .select('service_price_snapshot, commission_amount, payment_status, is_void')
    .eq('shop_id', shopId)
    .eq('barber_id', barberId)
    .eq('is_void', false)
    .gte('transaction_date', from)
    .lte('transaction_date', to);

  let settleQuery = supabase
    .from('barber_payments')
    .select('amount, is_void')
    .eq('shop_id', shopId)
    .eq('barber_id', barberId)
    .eq('is_void', false)
    .gte('payment_date', from.slice(0, 10))
    .lte('payment_date', to.slice(0, 10));

  let allTxQuery = supabase
    .from('transactions')
    .select('commission_amount')
    .eq('shop_id', shopId)
    .eq('barber_id', barberId)
    .eq('is_void', false);

  let allSettleQuery = supabase
    .from('barber_payments')
    .select('amount')
    .eq('shop_id', shopId)
    .eq('barber_id', barberId)
    .eq('is_void', false);

  const [txRes, settleRes, allTxRes, allSettleRes] = await Promise.all([
    txQuery, settleQuery, allTxQuery, allSettleQuery
  ]);

  const txRows = txRes.data ?? [];
  const settleRows = settleRes.data ?? [];
  const allTxs = allTxRes.data ?? [];
  const allSettles = allSettleRes.data ?? [];

  const my_total_revenue = sumDecimal(txRows.map((t) => t.service_price_snapshot || t.price || 0));
  const my_commission_earned = sumDecimal(txRows.map((t) => t.commission_amount));
  const my_period_paid = sumDecimal(settleRows.map((s) => s.amount));

  const lifetime_commission = sumDecimal(allTxs.map((t) => t.commission_amount));
  const lifetime_paid = sumDecimal(allSettles.map((s) => s.amount));
  const my_outstanding_commission = calculateOutstandingCommission(lifetime_commission, lifetime_paid);

  return {
    is_barber: true,
    my_services_count: txRows.length,
    my_total_revenue,
    my_commission_earned,
    my_period_paid,
    my_total_paid: lifetime_paid,
    my_outstanding_commission,
    transaction_count: txRows.length,
  };
}

// ─── GET /api/dashboard/overview ─────────────────────────────────────────────
export async function getOverview(req, res) {
  const { period = 'month' } = req.query;
  const targetShopId = getActiveShopId(req);
  const periods = ['today', 'week', 'month', 'year'];

  // 1. Role: Barber
  if (req.user?.role === 'barber' && req.user.barber_id) {
    const barberId = req.user.barber_id;
    const result = {};

    for (const p of periods) {
      const bounds = getPeriodBounds(p);
      result[p] = await fetchBarberKPIsForRange(bounds.from, bounds.to, targetShopId, barberId);
      result[p].period_from = bounds.from;
      result[p].period_to   = bounds.to;
    }

    // Get barber profile details
    const { data: barberProfile } = await supabase
      .from('barbers')
      .select('*')
      .eq('id', barberId)
      .eq('shop_id', targetShopId)
      .single();

    // Today's appointments for this barber
    const todayDate = format(toZonedTime(new Date(), TZ), 'yyyy-MM-dd', { timeZone: TZ });
    const { data: todayAppointments } = await supabase
      .from('appointments')
      .select('*, services(name, name_ar, price)')
      .eq('shop_id', targetShopId)
      .eq('barber_id', barberId)
      .eq('appointment_date', todayDate)
      .order('appointment_time', { ascending: true });

    // Recent services for this barber
    const { data: recentTxs } = await supabase
      .from('transactions')
      .select('*, services(name, name_ar)')
      .eq('shop_id', targetShopId)
      .eq('barber_id', barberId)
      .eq('is_void', false)
      .order('transaction_date', { ascending: false })
      .limit(10);

    const chosen = result[period] || result.month;
    return res.json({
      success: true,
      data: {
        role: 'barber',
        barber: barberProfile,
        ...chosen,
        periods: result,
        today_appointments: todayAppointments || [],
        recent_transactions: recentTxs || [],
      },
    });
  }

  // 2. Role: Customer
  if (req.user?.role === 'customer') {
    const customerId = req.user.id;
    const todayDate = format(toZonedTime(new Date(), TZ), 'yyyy-MM-dd', { timeZone: TZ });

    let upcomingQuery = supabase
      .from('appointments')
      .select('*, barbers(name, name_ar, phone), services(name, name_ar, price)')
      .gte('appointment_date', todayDate)
      .neq('status', 'cancelled')
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true })
      .limit(10);

    let pastQuery = supabase
      .from('appointments')
      .select('*, barbers(name, name_ar, phone), services(name, name_ar, price)')
      .or(`appointment_date.lt.${todayDate},status.eq.cancelled,status.eq.completed`)
      .order('appointment_date', { ascending: false })
      .limit(15);

    upcomingQuery = upcomingQuery.eq('customer_id', customerId);
    pastQuery = pastQuery.eq('customer_id', customerId);

    const [upcomingRes, pastRes, servicesRes, shopRes] = await Promise.all([
      upcomingQuery,
      pastQuery,
      supabase
        .from('services')
        .select('*')
        .eq('shop_id', targetShopId || '00000000-0000-0000-0000-000000000001')
        .eq('is_active', true)
        .order('price', { ascending: true })
        .limit(20),
      supabase
        .from('shops')
        .select('name, name_ar, phone, address, working_hours')
        .eq('id', targetShopId)
        .single(),
    ]);

    return res.json({
      success: true,
      data: {
        role: 'customer',
        customer_name: req.user.full_name,
        customer_email: req.user.email,
        customer_phone: req.user.phone,
        upcoming_appointments: upcomingRes.data || [],
        past_appointments: pastRes.data || [],
        total_visits: (pastRes.data || []).length,
        services: servicesRes.data || [],
        shop: shopRes.data || null,
      },
    });
  }

  // 3. Role: Owner (or admin / default)
  const result = {};
  for (const p of periods) {
    const bounds = getPeriodBounds(p);
    result[p] = await fetchKPIsForRange(bounds.from, bounds.to, targetShopId);
    result[p].period_from = bounds.from;
    result[p].period_to   = bounds.to;
  }

  const chosen = result[period] || result.month;
  return res.json({
    success: true,
    data: {
      role: 'owner',
      ...chosen,
      periods: result,
    },
  });
}

// ─── GET /api/dashboard/barber-summary ───────────────────────────────────────
export async function getBarberSummary(req, res) {
  const { period = 'month' } = req.query;
  const targetShopId = getActiveShopId(req);
  const bounds = getPeriodBounds(period) ?? getPeriodBounds('month');

  // If customer, do not reveal barbers commission breakdown
  if (req.user?.role === 'customer') {
    return res.json({ success: true, data: [] });
  }

  let barberQuery = supabase
    .from('barbers')
    .select('id, name, name_ar, commission_rate')
    .eq('shop_id', targetShopId)
    .eq('is_active', true);

  // If barber, ONLY query and return their own summary row
  if (req.user?.role === 'barber' && req.user.barber_id) {
    barberQuery = barberQuery.eq('id', req.user.barber_id);
  }

  const { data: barbers, error: barberErr } = await barberQuery;

  if (barberErr) return res.status(500).json({ success: false, error: barberErr.message });

  const summaries = await Promise.all(
    (barbers || []).map(async (barber) => {
      const { data: txRows } = await supabase
        .from('transactions')
        .select('service_price_snapshot, commission_amount, shop_share')
        .eq('shop_id', targetShopId)
        .eq('barber_id', barber.id)
        .eq('is_void', false)
        .gte('transaction_date', bounds.from)
        .lte('transaction_date', bounds.to);

      const { data: settleRows } = await supabase
        .from('barber_payments')
        .select('amount')
        .eq('shop_id', targetShopId)
        .eq('barber_id', barber.id)
        .eq('is_void', false);

      const total_revenue          = sumDecimal((txRows ?? []).map((t) => t.service_price_snapshot || t.price || 0));
      const total_commission       = sumDecimal((txRows ?? []).map((t) => t.commission_amount));
      const total_shop_share       = sumDecimal((txRows ?? []).map((t) => t.shop_share));
      const total_paid             = sumDecimal((settleRows ?? []).map((s) => s.amount));
      const outstanding_commission = calculateOutstandingCommission(total_commission, total_paid);

      return {
        barber_id:            barber.id,
        barber: {
          id: barber.id,
          name: barber.name,
          name_ar: barber.name_ar || barber.name,
          commission_rate: barber.commission_rate,
        },
        name:                 barber.name,
        name_ar:              barber.name_ar || barber.name,
        commission_rate:      barber.commission_rate,
        transaction_count:    (txRows ?? []).length,
        service_count:        (txRows ?? []).length,
        total_revenue,
        total_commission,
        commission_earned:    total_commission,
        total_shop_share:     req.user?.role === 'barber' ? 0 : total_shop_share,
        total_paid,
        outstanding:          outstanding_commission,
        outstanding_commission,
      };
    })
  );

  return res.json({ success: true, data: summaries, meta: { period, ...bounds } });
}

// ─── GET /api/dashboard/expense-breakdown ────────────────────────────────────
export async function getExpenseBreakdown(req, res) {
  // CRITICAL: ONLY owner/admin can view shop expenses!
  if (req.user?.role !== 'owner' && req.user?.role !== 'admin') {
    return res.json({ success: true, data: [] });
  }

  const { period = 'month' } = req.query;
  const targetShopId = getActiveShopId(req);
  const bounds = getPeriodBounds(period) ?? getPeriodBounds('month');

  const { data, error } = await supabase
    .from('expenses')
    .select('amount, payment_status, expense_categories(id, name, name_ar)')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('date_incurred', bounds.from.slice(0, 10))
    .lte('date_incurred', bounds.to.slice(0, 10));

  if (error) return res.status(500).json({ success: false, error: error.message });

  // Group by category
  const grouped = {};
  for (const row of (data || [])) {
    const catId     = row.expense_categories?.id      ?? 'uncategorized';
    const catNameAr = row.expense_categories?.name_ar ?? row.expense_categories?.name ?? 'غير مصنّف';

    if (!grouped[catId]) {
      grouped[catId] = {
        category_id: catId,
        category_name: catNameAr,
        category_ar: catNameAr,
        name: catNameAr,
        total: 0,
        count: 0
      };
    }
    grouped[catId].total = sumDecimal([grouped[catId].total, row.amount]);
    grouped[catId].count += 1;
  }

  const grandTotal = sumDecimal(Object.values(grouped).map(g => g.total));
  const breakdown = Object.values(grouped)
    .map(g => ({
      ...g,
      percentage: grandTotal > 0 ? (g.total / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return res.json({ success: true, data: breakdown, meta: { period, ...bounds } });
}

// ─── GET /api/dashboard/chart-data?period=month ──────────────────────────────
export async function getChartData(req, res) {
  const { period = 'month' } = req.query;
  const targetShopId = getActiveShopId(req);
  const bounds = getPeriodBounds(period) ?? getPeriodBounds('month');

  // 1. Customer: no chart
  if (req.user?.role === 'customer') {
    return res.json({ success: true, data: [] });
  }

  // 2. Barber: only this barber's revenue & commission
  if (req.user?.role === 'barber' && req.user.barber_id) {
    const { data: txRows, error: txErr } = await supabase
      .from('transactions')
      .select('service_price_snapshot, commission_amount, transaction_date')
      .eq('shop_id', targetShopId)
      .eq('barber_id', req.user.barber_id)
      .eq('is_void', false)
      .gte('transaction_date', bounds.from)
      .lte('transaction_date', bounds.to)
      .order('transaction_date', { ascending: true });

    if (txErr) return res.status(500).json({ success: false, error: txErr.message });

    const txByDate = {};
    for (const row of (txRows || [])) {
      const dateKey = row.transaction_date.slice(0, 10);
      if (!txByDate[dateKey]) {
        txByDate[dateKey] = { revenue: 0, commission: 0 };
      }
      const rowPrice = row.service_price_snapshot || row.price || 0;
      txByDate[dateKey].revenue    = sumDecimal([txByDate[dateKey].revenue, rowPrice]);
      txByDate[dateKey].commission = sumDecimal([txByDate[dateKey].commission, row.commission_amount]);
    }

    const chartData = Object.keys(txByDate).sort().map((date) => ({
      date,
      label: date,
      revenue:    txByDate[date].revenue,
      commission: txByDate[date].commission,
      shop_share: 0,
      expenses:   0,
      net_profit: 0,
    }));

    return res.json({ success: true, data: chartData, meta: { period, ...bounds } });
  }

  // 3. Owner: full financial breakdown
  const { data: txRows, error: txErr } = await supabase
    .from('transactions')
    .select('service_price_snapshot, commission_amount, shop_share, transaction_date')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('transaction_date', bounds.from)
    .lte('transaction_date', bounds.to)
    .order('transaction_date', { ascending: true });

  if (txErr) return res.status(500).json({ success: false, error: txErr.message });

  const { data: expRows, error: expErr } = await supabase
    .from('expenses')
    .select('amount, date_incurred')
    .eq('shop_id', targetShopId)
    .eq('is_void', false)
    .gte('date_incurred', bounds.from.slice(0, 10))
    .lte('date_incurred', bounds.to.slice(0, 10));

  if (expErr) return res.status(500).json({ success: false, error: expErr.message });

  const txByDate = {};
  for (const row of (txRows || [])) {
    const dateKey = row.transaction_date.slice(0, 10);
    if (!txByDate[dateKey]) {
      txByDate[dateKey] = { revenue: 0, commission: 0, shop_share: 0 };
    }
    const rowPrice = row.service_price_snapshot || row.price || 0;
    txByDate[dateKey].revenue     = sumDecimal([txByDate[dateKey].revenue, rowPrice]);
    txByDate[dateKey].commission  = sumDecimal([txByDate[dateKey].commission, row.commission_amount]);
    txByDate[dateKey].shop_share  = sumDecimal([txByDate[dateKey].shop_share, row.shop_share]);
  }

  const expByDate = {};
  for (const row of (expRows || [])) {
    const dateKey = (row.date_incurred || '').slice(0, 10);
    if (!expByDate[dateKey]) expByDate[dateKey] = 0;
    expByDate[dateKey] = sumDecimal([expByDate[dateKey], row.amount]);
  }

  const allDates = new Set([...Object.keys(txByDate), ...Object.keys(expByDate)]);
  const chartData = Array.from(allDates)
    .sort()
    .map((date) => ({
      date,
      label: date,
      revenue:     txByDate[date]?.revenue    ?? 0,
      commission:  txByDate[date]?.commission ?? 0,
      shop_share:  txByDate[date]?.shop_share ?? 0,
      expenses:    expByDate[date]            ?? 0,
      net_profit:  subtractDecimal(
        txByDate[date]?.shop_share ?? 0,
        expByDate[date]            ?? 0
      ),
    }));

  return res.json({ success: true, data: chartData, meta: { period, ...bounds } });
}
