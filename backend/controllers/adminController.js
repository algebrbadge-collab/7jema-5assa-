import supabase from '../config/supabase.js';
import { realtimeHub } from '../realtime/hub.js';
import { logAudit } from '../utils/auditLog.js';
import { isMissingSchemaError, logUserActivity, parseUserAgent } from '../utils/activityLogger.js';
import { isUserCurrentlyBanned } from '../middleware/auth.js';
import { sumDecimal } from '../utils/financialCalc.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';

const ONLINE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes since last_active_at
const ADMIN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

function sanitizeUser(user) {
  if (!user) return null;
  const {
    password_hash: _pw,
    reset_token: _rt,
    reset_token_expiry: _rte,
    two_factor_secret: _tfs,
    verification_token: _vt,
    ...safe
  } = user;
  return {
    ...safe,
    is_banned: isUserCurrentlyBanned(user),
    parsed_device: parseUserAgent(user.last_user_agent),
  };
}

function classifySession(session, user) {
  const now = Date.now();
  const expiresMs = session.expires_at ? new Date(session.expires_at).getTime() : 0;
  const lastActiveMs = session.last_active_at ? new Date(session.last_active_at).getTime() : 0;
  const createdMs = session.created_at ? new Date(session.created_at).getTime() : 0;
  const revokedMs = session.revoked_at ? new Date(session.revoked_at).getTime() : null;

  let status = 'ACTIVE';
  if (session.is_revoked) {
    if (session.revoke_reason === 'account_banned') status = 'BANNED';
    else if (session.revoke_reason === 'admin_force_logout') status = 'KICKED';
    else status = 'EXITED';
  } else if (expiresMs && expiresMs <= now) {
    status = 'EXPIRED';
  } else if (lastActiveMs && now - lastActiveMs <= ONLINE_WINDOW_MS) {
    status = 'ONLINE';
  }

  const endMs = session.is_revoked
    ? (revokedMs || lastActiveMs || now)
    : (expiresMs && expiresMs <= now ? expiresMs : (lastActiveMs || now));
  const durationSeconds = createdMs ? Math.max(0, Math.round((endMs - createdMs) / 1000)) : 0;

  return {
    id: session.id,
    user_id: session.user_id,
    ip_address: session.ip_address || null,
    device_info: session.device_info || null,
    parsed_device: parseUserAgent(session.device_info),
    current_path: session.current_path || null,
    entered_at: session.created_at,
    last_active_at: session.last_active_at,
    exited_at: session.is_revoked ? (session.revoked_at || session.last_active_at) : (status === 'EXPIRED' ? session.expires_at : null),
    expires_at: session.expires_at,
    is_revoked: Boolean(session.is_revoked),
    revoke_reason: session.revoke_reason || null,
    duration_seconds: durationSeconds,
    status,
    user: user ? sanitizeUser(user) : null,
  };
}

async function safeSelectAll(table, columns = '*', orderCol = 'created_at', limit = 1000) {
  let query = supabase.from(table).select(columns);
  if (orderCol) query = query.order(orderCol, { ascending: false });
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  if (error) {
    if (isMissingSchemaError(error)) return { data: [], missingSchema: true };
    throw error;
  }
  return { data: data || [], missingSchema: false };
}

async function insertSecurityLog({ shopId = null, userId = null, eventType, ipAddress = null, userAgent = null, details = {} }) {
  try {
    await supabase.from('security_logs').insert({
      id: uuidv4(),
      shop_id: shopId,
      user_id: userId,
      event_type: eventType,
      ip_address: ipAddress || 'unknown',
      user_agent: userAgent || 'unknown',
      details: details || {},
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[AdminSecurityLog] Error:', err.message);
  }
}

// ─── GET /api/admin/overview ──────────────────────────────────────────────────
export async function getAdminOverview(req, res) {
  try {
    const [
      usersRes,
      shopsRes,
      sessionsRes,
      appointmentsRes,
      transactionsRes,
      expensesRes,
      paymentsRes,
      activityRes,
      secLogsRes,
    ] = await Promise.all([
      safeSelectAll('users', '*', 'created_at', 2000),
      safeSelectAll('shops', '*', 'created_at', 500),
      safeSelectAll('user_sessions', 'id, user_id, device_info, ip_address, last_active_at, expires_at, is_revoked, created_at, revoked_at, revoke_reason, current_path', 'last_active_at', 2000)
        .catch(async () => safeSelectAll('user_sessions', 'id, user_id, device_info, ip_address, last_active_at, expires_at, is_revoked, created_at', 'last_active_at', 2000)),
      safeSelectAll('appointments', 'id, shop_id, customer_id, status, total_price, appointment_date, created_at', 'created_at', 3000),
      safeSelectAll('transactions', 'id, shop_id, service_price_snapshot, commission_amount, shop_share, amount_collected, payment_status, is_void, transaction_date', 'transaction_date', 3000),
      safeSelectAll('expenses', 'id, shop_id, amount, payment_status, is_void, date_incurred', 'created_at', 2000),
      safeSelectAll('barber_payments', 'id, shop_id, amount, is_void, payment_date', 'created_at', 2000),
      safeSelectAll('user_activity_logs', '*', 'created_at', 250),
      safeSelectAll('security_logs', '*', 'created_at', 250),
    ]);

    const users = usersRes.data;
    const shops = shopsRes.data;
    const sessions = sessionsRes.data;
    const appointments = appointmentsRes.data;
    const transactions = transactionsRes.data.filter((t) => !t.is_void);
    const expenses = expensesRes.data.filter((e) => !e.is_void);
    const payments = paymentsRes.data.filter((p) => !p.is_void);

    // Check migration 007 readiness
    const hasBanColumn = users.length === 0 || Object.prototype.hasOwnProperty.call(users[0], 'is_banned');
    const schemaReady = !activityRes.missingSchema && hasBanColumn;

    const userMap = new Map(users.map((u) => [u.id, u]));
    const shopMap = new Map(shops.map((s) => [s.id, s]));

    const classifiedSessions = sessions.map((s) => classifySession(s, userMap.get(s.user_id)));
    const onlineSessions = classifiedSessions.filter((s) => s.status === 'ONLINE');
    const activeSessions = classifiedSessions.filter((s) => s.status === 'ONLINE' || s.status === 'ACTIVE');
    const onlineUserIds = new Set(onlineSessions.map((s) => s.user_id));

    const todayStr = new Date().toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(Date.now() - 6 * 86400000);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const unifiedEvents = (activityRes.data.length > 0 ? activityRes.data : secLogsRes.data.map((l) => ({
      id: l.id,
      user_id: l.user_id,
      shop_id: l.shop_id,
      event_type: l.event_type,
      category: l.event_type?.includes('LOGIN') || l.event_type?.includes('LOGOUT') ? 'auth' : 'security',
      ip_address: l.ip_address,
      user_agent: l.user_agent,
      summary: l.event_type,
      details: l.details,
      created_at: l.created_at,
    }))).map((evt) => {
      const u = evt.user_id ? userMap.get(evt.user_id) : null;
      const sh = evt.shop_id ? shopMap.get(evt.shop_id) : null;
      return {
        ...evt,
        user: u ? sanitizeUser(u) : null,
        shop: sh ? { id: sh.id, name: sh.name, name_ar: sh.name_ar } : null,
        parsed_device: parseUserAgent(evt.user_agent),
      };
    });

    const isToday = (iso) => String(iso || '').slice(0, 10) === todayStr;

    const loginsToday = secLogsRes.data.filter((l) => l.event_type === 'LOGIN_SUCCESS' && isToday(l.created_at)).length;
    const logoutsToday = secLogsRes.data.filter((l) => ['LOGOUT', 'LOGOUT_ALL'].includes(l.event_type) && isToday(l.created_at)).length;
    const failedLoginsToday = secLogsRes.data.filter((l) => l.event_type === 'LOGIN_FAILED' && isToday(l.created_at)).length;
    const blockedBannedToday = secLogsRes.data.filter((l) => l.event_type === 'LOGIN_BLOCKED_BANNED' && isToday(l.created_at)).length;

    // 7-day timeline
    const timelineMap = new Map();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      timelineMap.set(key, {
        date: key,
        label: key.slice(5),
        logins: 0,
        logouts: 0,
        bookings: 0,
        transactions: 0,
        revenue: 0,
      });
    }

    for (const s of secLogsRes.data) {
      const day = String(s.created_at || '').slice(0, 10);
      const bucket = timelineMap.get(day);
      if (!bucket) continue;
      if (s.event_type === 'LOGIN_SUCCESS') bucket.logins += 1;
      if (s.event_type === 'LOGOUT' || s.event_type === 'LOGOUT_ALL') bucket.logouts += 1;
    }
    for (const a of appointments) {
      const day = String(a.created_at || a.appointment_date || '').slice(0, 10);
      const bucket = timelineMap.get(day);
      if (bucket) bucket.bookings += 1;
    }
    for (const t of transactions) {
      const day = String(t.transaction_date || '').slice(0, 10);
      const bucket = timelineMap.get(day);
      if (bucket) {
        bucket.transactions += 1;
        bucket.revenue = Number((bucket.revenue + Number(t.service_price_snapshot || 0)).toFixed(3));
      }
    }

    return res.json({
      success: true,
      data: {
        schema_ready: schemaReady,
        counts: {
          total_users: users.length,
          owners: users.filter((u) => u.role === 'owner').length,
          barbers: users.filter((u) => u.role === 'barber').length,
          customers: users.filter((u) => u.role === 'customer').length,
          admins: users.filter((u) => u.role === 'admin').length,
          verified_users: users.filter((u) => u.is_verified).length,
          banned_users: users.filter((u) => isUserCurrentlyBanned(u)).length,
          online_users: onlineUserIds.size,
          active_sessions: activeSessions.length,
          total_shops: shops.length,
          active_shops: shops.filter((s) => s.is_active !== false).length,
          suspended_shops: shops.filter((s) => s.is_active === false).length,
          total_appointments: appointments.length,
          today_appointments: appointments.filter((a) => a.appointment_date === todayStr).length,
          total_transactions: transactions.length,
          total_expenses: expenses.length,
        },
        financials: {
          total_revenue: sumDecimal(transactions.map((t) => t.service_price_snapshot || 0)),
          total_collected: sumDecimal(transactions.map((t) => t.amount_collected || 0)),
          total_commissions: sumDecimal(transactions.map((t) => t.commission_amount || 0)),
          total_shop_share: sumDecimal(transactions.map((t) => t.shop_share || 0)),
          total_expenses_incurred: sumDecimal(expenses.map((e) => e.amount || 0)),
          total_paid_to_barbers: sumDecimal(payments.map((p) => p.amount || 0)),
        },
        entries_exits: {
          logins_today: loginsToday,
          logouts_today: logoutsToday,
          failed_logins_today: failedLoginsToday,
          blocked_banned_today: blockedBannedToday,
          entries_7d: secLogsRes.data.filter((l) => l.event_type === 'LOGIN_SUCCESS' && new Date(l.created_at) >= sevenDaysAgo).length,
          exits_7d: secLogsRes.data.filter((l) => ['LOGOUT', 'LOGOUT_ALL'].includes(l.event_type) && new Date(l.created_at) >= sevenDaysAgo).length,
        },
        realtime: realtimeHub.stats(),
        timeline_7d: Array.from(timelineMap.values()),
        live_sessions: activeSessions.slice(0, 15).map((s) => ({
          ...s,
          shop: s.user?.shop_id ? shopMap.get(s.user.shop_id) || null : null,
        })),
        recent_activity: unifiedEvents.slice(0, 30),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/admin/accounts ──────────────────────────────────────────────────
export async function listAccounts(req, res) {
  try {
    const {
      search = '',
      role = 'all',
      status = 'all',
      shop_id = '',
      sort = 'newest',
      limit = 100,
      offset = 0,
    } = req.query;

    const [usersRes, shopsRes, sessionsRes, appointmentsRes, transactionsRes] = await Promise.all([
      safeSelectAll('users', '*', 'created_at', 2000),
      safeSelectAll('shops', 'id, name, name_ar, slug, is_active', 'created_at', 500),
      safeSelectAll('user_sessions', 'id, user_id, ip_address, device_info, last_active_at, expires_at, is_revoked, created_at, revoked_at, revoke_reason, current_path', 'last_active_at', 2000)
        .catch(async () => safeSelectAll('user_sessions', 'id, user_id, ip_address, device_info, last_active_at, expires_at, is_revoked, created_at', 'last_active_at', 2000)),
      safeSelectAll('appointments', 'id, shop_id, customer_id, barber_id, total_price, status', 'created_at', 3000),
      safeSelectAll('transactions', 'id, shop_id, barber_id, service_price_snapshot, is_void', 'transaction_date', 3000),
    ]);

    const shopMap = new Map(shopsRes.data.map((s) => [s.id, s]));
    const sessionsByUser = new Map();
    for (const s of sessionsRes.data) {
      if (!sessionsByUser.has(s.user_id)) sessionsByUser.set(s.user_id, []);
      sessionsByUser.get(s.user_id).push(classifySession(s));
    }

    const apptsByCustomer = new Map();
    const apptsByBarber = new Map();
    const apptsByShop = new Map();
    for (const a of appointmentsRes.data) {
      if (a.customer_id) {
        const cur = apptsByCustomer.get(a.customer_id) || { count: 0, spent: 0 };
        cur.count += 1;
        if (a.status !== 'cancelled') cur.spent += Number(a.total_price || 0);
        apptsByCustomer.set(a.customer_id, cur);
      }
      if (a.barber_id) apptsByBarber.set(a.barber_id, (apptsByBarber.get(a.barber_id) || 0) + 1);
      if (a.shop_id) apptsByShop.set(a.shop_id, (apptsByShop.get(a.shop_id) || 0) + 1);
    }

    const txByBarber = new Map();
    const txByShop = new Map();
    for (const t of transactionsRes.data) {
      if (t.is_void) continue;
      if (t.barber_id) {
        const cur = txByBarber.get(t.barber_id) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(t.service_price_snapshot || 0);
        txByBarber.set(t.barber_id, cur);
      }
      if (t.shop_id) {
        const cur = txByShop.get(t.shop_id) || { count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(t.service_price_snapshot || 0);
        txByShop.set(t.shop_id, cur);
      }
    }

    let enriched = usersRes.data.map((raw) => {
      const safe = sanitizeUser(raw);
      const userSessions = sessionsByUser.get(raw.id) || [];
      const activeSess = userSessions.filter((s) => s.status === 'ONLINE' || s.status === 'ACTIVE');
      const onlineSess = userSessions.filter((s) => s.status === 'ONLINE');
      const closedSess = userSessions.filter((s) => s.exited_at);

      const latestSess = userSessions[0] || null;
      const lastExit = closedSess[0]?.exited_at || null;

      let activityCount = 0;
      let monetaryTotal = 0;
      if (raw.role === 'customer') {
        const c = apptsByCustomer.get(raw.id);
        activityCount = c?.count || 0;
        monetaryTotal = Number((c?.spent || 0).toFixed(3));
      } else if (raw.role === 'barber' && raw.barber_id) {
        const b = txByBarber.get(raw.barber_id);
        activityCount = (b?.count || 0) + (apptsByBarber.get(raw.barber_id) || 0);
        monetaryTotal = Number((b?.total || 0).toFixed(3));
      } else if (raw.role === 'owner' && raw.shop_id) {
        const sh = txByShop.get(raw.shop_id);
        activityCount = (sh?.count || 0) + (apptsByShop.get(raw.shop_id) || 0);
        monetaryTotal = Number((sh?.total || 0).toFixed(3));
      }

      return {
        ...safe,
        shop: raw.shop_id ? shopMap.get(raw.shop_id) || null : null,
        is_online: onlineSess.length > 0,
        active_sessions_count: activeSess.length,
        total_sessions_count: userSessions.length,
        current_path: onlineSess[0]?.current_path || latestSess?.current_path || null,
        last_enter_at: latestSess?.entered_at || raw.last_login_at || null,
        last_exit_at: lastExit,
        last_seen_at: raw.last_seen_at || latestSess?.last_active_at || raw.last_login_at || null,
        last_ip: raw.last_ip || latestSess?.ip_address || null,
        parsed_device: parseUserAgent(raw.last_user_agent || latestSess?.device_info),
        activity_count: activityCount,
        monetary_total: monetaryTotal,
      };
    });

    const q = String(search || '').trim().toLowerCase();
    if (q) {
      enriched = enriched.filter((u) =>
        [u.full_name, u.email, u.phone, u.last_ip, u.shop?.name, u.shop?.name_ar, u.ban_reason]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    if (role && role !== 'all') {
      enriched = enriched.filter((u) => u.role === role);
    }

    if (shop_id) {
      enriched = enriched.filter((u) => u.shop_id === shop_id);
    }

    if (status === 'online') enriched = enriched.filter((u) => u.is_online && !u.is_banned);
    else if (status === 'banned') enriched = enriched.filter((u) => u.is_banned);
    else if (status === 'unverified') enriched = enriched.filter((u) => !u.is_verified);
    else if (status === 'active') enriched = enriched.filter((u) => !u.is_banned && u.is_verified);

    if (sort === 'last_seen') {
      enriched.sort((a, b) => new Date(b.last_seen_at || 0).getTime() - new Date(a.last_seen_at || 0).getTime());
    } else if (sort === 'last_login') {
      enriched.sort((a, b) => new Date(b.last_enter_at || 0).getTime() - new Date(a.last_enter_at || 0).getTime());
    } else if (sort === 'most_active') {
      enriched.sort((a, b) => (b.activity_count + b.total_sessions_count) - (a.activity_count + a.total_sessions_count));
    } else {
      enriched.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    }

    const total = enriched.length;
    const lim = Math.min(200, Math.max(1, Number(limit) || 100));
    const off = Math.max(0, Number(offset) || 0);
    const sliced = enriched.slice(off, off + lim);

    return res.json({
      success: true,
      data: sliced,
      meta: { total, limit: lim, offset: off },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/admin/accounts/:id ──────────────────────────────────────────────
export async function getAccountDossier(req, res) {
  try {
    const { id } = req.params;
    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (userErr) throw userErr;
    if (!user) return res.status(404).json({ success: false, error: 'الحساب غير موجود' });

    const [
      shopRes,
      barberRes,
      sessionsRes,
      secLogsRes,
      actLogsRes,
      auditRes,
    ] = await Promise.all([
      user.shop_id
        ? supabase.from('shops').select('id, name, name_ar, slug, phone, address, working_hours, is_active, suspended_at, suspended_reason, created_at').eq('id', user.shop_id).maybeSingle()
        : Promise.resolve({ data: null }),
      user.barber_id
        ? supabase.from('barbers').select('*').eq('id', user.barber_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('user_sessions').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(100),
      supabase.from('security_logs').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(100),
      supabase.from('user_activity_logs').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(150)
        .then((r) => (r.error && isMissingSchemaError(r.error) ? { data: [] } : r)),
      supabase.from('audit_log').select('*').eq('performed_by', id).order('created_at', { ascending: false }).limit(50),
    ]);

    let appointments = [];
    if (user.role === 'customer') {
      const { data } = await supabase
        .from('appointments')
        .select('*, shops(id, name, name_ar), barbers(id, name, name_ar), services(id, name, name_ar, price)')
        .eq('customer_id', id)
        .order('appointment_date', { ascending: false })
        .limit(100);
      appointments = data || [];
    } else if (user.role === 'barber' && user.barber_id) {
      const { data } = await supabase
        .from('appointments')
        .select('*, barbers(id, name, name_ar), services(id, name, name_ar, price)')
        .eq('barber_id', user.barber_id)
        .order('appointment_date', { ascending: false })
        .limit(100);
      appointments = data || [];
    } else if (user.shop_id) {
      const { data } = await supabase
        .from('appointments')
        .select('*, barbers(id, name, name_ar), services(id, name, name_ar, price)')
        .eq('shop_id', user.shop_id)
        .order('appointment_date', { ascending: false })
        .limit(100);
      appointments = data || [];
    }

    let transactions = [];
    if (user.role === 'barber' && user.barber_id) {
      const { data } = await supabase
        .from('transactions')
        .select('*, services(name, name_ar)')
        .eq('barber_id', user.barber_id)
        .order('transaction_date', { ascending: false })
        .limit(100);
      transactions = data || [];
    } else if (user.shop_id && user.role === 'owner') {
      const { data } = await supabase
        .from('transactions')
        .select('*, barbers(name, name_ar), services(name, name_ar)')
        .eq('shop_id', user.shop_id)
        .order('transaction_date', { ascending: false })
        .limit(100);
      transactions = data || [];
    }

    let shopTeam = [];
    if (user.shop_id && user.role === 'owner') {
      const { data } = await supabase
        .from('users')
        .select('id, full_name, email, phone, role, is_verified, last_login_at, created_at')
        .eq('shop_id', user.shop_id)
        .order('created_at', { ascending: true });
      shopTeam = data || [];
    }

    const sessions = (sessionsRes.data || []).map((s) => classifySession(s));
    const isOnline = sessions.some((s) => s.status === 'ONLINE');

    // Merge activity + security logs into unified chronological timeline
    const timeline = [];
    const seenIds = new Set();
    for (const evt of actLogsRes.data || []) {
      seenIds.add(evt.id);
      timeline.push({ ...evt, source: 'activity', parsed_device: parseUserAgent(evt.user_agent) });
    }
    for (const sec of secLogsRes.data || []) {
      if (seenIds.has(sec.id)) continue;
      timeline.push({
        id: sec.id,
        user_id: sec.user_id,
        shop_id: sec.shop_id,
        event_type: sec.event_type,
        category: 'security',
        ip_address: sec.ip_address,
        user_agent: sec.user_agent,
        parsed_device: parseUserAgent(sec.user_agent),
        summary: sec.event_type,
        details: sec.details,
        created_at: sec.created_at,
        source: 'security',
      });
    }
    for (const aud of auditRes.data || []) {
      timeline.push({
        id: aud.id,
        user_id: id,
        event_type: `AUDIT_${aud.action}_${String(aud.table_name || '').toUpperCase()}`,
        category: 'audit',
        summary: `${aud.action} on ${aud.table_name}`,
        details: { record_id: aud.record_id, reason: aud.reason, old_values: aud.old_values, new_values: aud.new_values },
        created_at: aud.created_at,
        source: 'audit',
      });
    }
    timeline.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return res.json({
      success: true,
      data: {
        user: { ...sanitizeUser(user), is_online: isOnline },
        shop: shopRes.data || null,
        barber: barberRes.data || null,
        shop_team: shopTeam,
        sessions,
        timeline: timeline.slice(0, 150),
        appointments,
        transactions,
        summary: {
          total_sessions: sessions.length,
          active_sessions: sessions.filter((s) => s.status === 'ONLINE' || s.status === 'ACTIVE').length,
          total_appointments: appointments.length,
          completed_appointments: appointments.filter((a) => a.status === 'completed').length,
          cancelled_appointments: appointments.filter((a) => a.status === 'cancelled').length,
          total_spent: user.role === 'customer'
            ? sumDecimal(appointments.filter((a) => a.status !== 'cancelled').map((a) => a.total_price || 0))
            : sumDecimal(transactions.filter((t) => !t.is_void).map((t) => t.service_price_snapshot || 0)),
        },
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/accounts/:id/ban ─────────────────────────────────────────
export async function banAccount(req, res) {
  try {
    const { id } = req.params;
    const { reason = '', duration_hours = null } = req.body || {};

    if (id === req.user.id) {
      return res.status(400).json({ success: false, error: 'لا يمكنك حظر حسابك الشخصي كمدير عام' });
    }

    const { data: target, error: fetchErr } = await supabase
      .from('users')
      .select('id, email, full_name, role, shop_id, is_banned')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr && isMissingSchemaError(fetchErr)) {
      return res.status(503).json({
        success: false,
        error: 'يرجى تطبيق ملف الترقية 007_super_admin_monitoring_and_bans.sql في قاعدة البيانات لتفعيل الحظر.',
      });
    }
    if (fetchErr) throw fetchErr;
    if (!target) return res.status(404).json({ success: false, error: 'الحساب غير موجود' });

    const nowIso = new Date().toISOString();
    const parsedHours = duration_hours !== null && duration_hours !== '' && Number(duration_hours) > 0
      ? Number(duration_hours)
      : null;
    const bannedUntil = parsedHours ? new Date(Date.now() + parsedHours * 3600_000).toISOString() : null;
    const cleanReason = String(reason || '').trim() || 'مخالفة شروط الاستخدام من قبل إدارة المنصة';

    const { data: updated, error: updateErr } = await supabase
      .from('users')
      .update({
        is_banned: true,
        banned_at: nowIso,
        banned_until: bannedUntil,
        ban_reason: cleanReason,
        banned_by: req.user.id,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) {
      if (isMissingSchemaError(updateErr)) {
        return res.status(503).json({
          success: false,
          error: 'أعمدة الحظر غير موجودة في قاعدة البيانات. يرجى تشغيل migration 007.',
        });
      }
      throw updateErr;
    }

    // Revoke all active sessions for the banned user immediately
    const { error: sessErr } = await supabase
      .from('user_sessions')
      .update({
        is_revoked: true,
        revoked_at: nowIso,
        revoke_reason: 'account_banned',
        revoked_by: req.user.id,
      })
      .eq('user_id', id)
      .eq('is_revoked', false);

    if (sessErr && isMissingSchemaError(sessErr)) {
      await supabase.from('user_sessions').update({ is_revoked: true }).eq('user_id', id);
    }

    // Disconnect live SSE streams immediately
    realtimeHub.disconnectUser(id, 'account_banned');

    await insertSecurityLog({
      shopId: target.shop_id,
      userId: id,
      eventType: 'ACCOUNT_BANNED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { banned_by: req.user.id, reason: cleanReason, banned_until: bannedUntil, duration_hours: parsedHours },
    });

    await logUserActivity({
      userId: id,
      shopId: target.shop_id,
      eventType: 'ACCOUNT_BANNED',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/accounts/${id}/ban`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تم حظر الحساب: ${target.full_name} (${target.email})`,
      details: { banned_by: req.user.id, reason: cleanReason, banned_until: bannedUntil },
    });

    await logAudit({
      table: 'users',
      recordId: id,
      action: 'UPDATE',
      oldData: { is_banned: target.is_banned },
      newData: { is_banned: true, ban_reason: cleanReason, banned_until: bannedUntil },
      performedBy: req.user.id,
      note: cleanReason,
    });

    return res.json({
      success: true,
      message: `تم حظر حساب ${target.full_name} وطرده من جميع الجلسات بنجاح`,
      data: sanitizeUser(updated),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/accounts/:id/unban ───────────────────────────────────────
export async function unbanAccount(req, res) {
  try {
    const { id } = req.params;
    const { data: target, error: fetchErr } = await supabase
      .from('users')
      .select('id, email, full_name, role, shop_id, is_banned')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!target) return res.status(404).json({ success: false, error: 'الحساب غير موجود' });

    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabase
      .from('users')
      .update({
        is_banned: false,
        banned_at: null,
        banned_until: null,
        ban_reason: null,
        banned_by: null,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    await insertSecurityLog({
      shopId: target.shop_id,
      userId: id,
      eventType: 'ACCOUNT_UNBANNED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { unbanned_by: req.user.id },
    });

    await logUserActivity({
      userId: id,
      shopId: target.shop_id,
      eventType: 'ACCOUNT_UNBANNED',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/accounts/${id}/unban`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تم رفع الحظر عن الحساب: ${target.full_name} (${target.email})`,
      details: { unbanned_by: req.user.id },
    });

    await logAudit({
      table: 'users',
      recordId: id,
      action: 'UPDATE',
      oldData: { is_banned: target.is_banned },
      newData: { is_banned: false },
      performedBy: req.user.id,
      note: 'Unbanned by Super Admin',
    });

    return res.json({
      success: true,
      message: `تم فك الحظر عن حساب ${target.full_name} بنجاح`,
      data: sanitizeUser(updated),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/accounts/:id/force-logout ────────────────────────────────
export async function forceLogoutAccount(req, res) {
  try {
    const { id } = req.params;
    const { data: target } = await supabase
      .from('users')
      .select('id, email, full_name, shop_id')
      .eq('id', id)
      .maybeSingle();
    if (!target) return res.status(404).json({ success: false, error: 'الحساب غير موجود' });

    const nowIso = new Date().toISOString();
    let { error } = await supabase
      .from('user_sessions')
      .update({
        is_revoked: true,
        revoked_at: nowIso,
        revoke_reason: 'admin_force_logout',
        revoked_by: req.user.id,
      })
      .eq('user_id', id)
      .eq('is_revoked', false);

    if (error && isMissingSchemaError(error)) {
      ({ error } = await supabase.from('user_sessions').update({ is_revoked: true }).eq('user_id', id));
    }
    if (error) throw error;

    realtimeHub.disconnectUser(id, 'admin_force_logout');

    await insertSecurityLog({
      shopId: target.shop_id,
      userId: id,
      eventType: 'ADMIN_FORCE_LOGOUT',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { kicked_by: req.user.id },
    });

    await logUserActivity({
      userId: id,
      shopId: target.shop_id,
      eventType: 'ADMIN_FORCE_LOGOUT',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/accounts/${id}/force-logout`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `إنهاء جلسات ${target.full_name} قسرياً من المدير العام`,
      details: { kicked_by: req.user.id },
    });

    return res.json({ success: true, message: `تم إنهاء جميع جلسات ${target.full_name} بنجاح` });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── PATCH /api/admin/accounts/:id ────────────────────────────────────────────
export async function updateAccountModeration(req, res) {
  try {
    const { id } = req.params;
    const { is_verified, role, full_name, phone, email } = req.body || {};

    const { data: target } = await supabase.from('users').select('*').eq('id', id).maybeSingle();
    if (!target) return res.status(404).json({ success: false, error: 'الحساب غير موجود' });

    const updates = { updated_at: new Date().toISOString() };
    if (typeof is_verified === 'boolean') {
      if (id === req.user.id && !is_verified) {
        return res.status(400).json({ success: false, error: 'لا يمكنك تعطيل حسابك الحالي' });
      }
      updates.is_verified = is_verified;
    }
    if (role !== undefined && role !== target.role) {
      if (id === req.user.id) {
        return res.status(400).json({ success: false, error: 'لا يمكنك تخفيض صلاحيات حسابك الحالي' });
      }
      if (!['owner', 'barber', 'customer'].includes(role)) {
        return res.status(400).json({ success: false, error: 'لا يمكن منح صلاحية المدير العام لأي حساب آخر' });
      }
      updates.role = role;
    }
    if (full_name !== undefined) {
      const clean = String(full_name || '').trim();
      if (clean.length < 2 || clean.length > 120) {
        return res.status(400).json({ success: false, error: 'الاسم يجب أن يكون بين 2 و120 حرفاً' });
      }
      updates.full_name = clean;
    }
    if (phone !== undefined) {
      const clean = String(phone || '').trim();
      if (clean.length > 30) return res.status(400).json({ success: false, error: 'رقم الهاتف غير صالح' });
      updates.phone = clean || null;
    }
    if (email !== undefined) {
      const clean = String(email || '').trim().toLowerCase();
      if (!ADMIN_EMAIL_RE.test(clean)) {
        return res.status(400).json({ success: false, error: 'البريد الإلكتروني غير صالح' });
      }
      if (clean !== String(target.email || '').toLowerCase()) {
        const { data: taken } = await supabase.from('users').select('id').eq('email', clean).maybeSingle();
        if (taken && taken.id !== id) {
          return res.status(409).json({ success: false, error: 'البريد الإلكتروني مستخدم في حساب آخر' });
        }
        updates.email = clean;
      }
    }

    const { data: updated, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;

    const { updated_at: _ignored, ...changed } = updates;
    await logUserActivity({
      userId: id,
      shopId: target.shop_id,
      eventType: 'ACCOUNT_UPDATED_BY_ADMIN',
      category: 'moderation',
      method: 'PATCH',
      path: `/api/admin/accounts/${id}`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تعديل بيانات الحساب: ${target.full_name}`,
      details: { changed, by: req.user.id },
    });

    return res.json({ success: true, data: sanitizeUser(updated), message: 'تم تحديث الحساب بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/accounts/:id/reset-password ──────────────────────────────
// Sets a new password for any account (or generates a strong temporary one),
// then ends all of that account's sessions so the new password takes effect now.
const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
function generateTemporaryPassword(length = 12) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
  return out;
}

export async function resetAccountPassword(req, res) {
  try {
    const { id } = req.params;
    if (id === req.user.id) {
      return res.status(400).json({ success: false, error: 'لتغيير كلمة مرورك استخدم إعدادات الأمان الخاصة بحسابك' });
    }
    const { data: target } = await supabase.from('users').select('id, full_name, shop_id, role').eq('id', id).maybeSingle();
    if (!target) return res.status(404).json({ success: false, error: 'الحساب غير موجود' });
    if (target.role === 'admin') {
      return res.status(403).json({ success: false, error: 'لا يمكن تعديل حساب مدير عام آخر' });
    }

    const provided = typeof req.body?.new_password === 'string' ? req.body.new_password.trim() : '';
    if (provided && provided.length < 8) {
      return res.status(400).json({ success: false, error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' });
    }
    const newPassword = provided || generateTemporaryPassword();
    const password_hash = await bcrypt.hash(newPassword, 10);

    const { error } = await supabase.from('users').update({ password_hash, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;

    const nowIso = new Date().toISOString();
    const { error: sessErr } = await supabase
      .from('user_sessions')
      .update({ is_revoked: true, revoked_at: nowIso, revoke_reason: 'admin_password_reset', revoked_by: req.user.id })
      .eq('user_id', id)
      .eq('is_revoked', false);
    if (sessErr && isMissingSchemaError(sessErr)) {
      await supabase.from('user_sessions').update({ is_revoked: true }).eq('user_id', id);
    }
    realtimeHub.disconnectUser(id, 'admin_password_reset');

    await insertSecurityLog({
      shopId: target.shop_id,
      userId: id,
      eventType: 'ADMIN_PASSWORD_RESET',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { reset_by: req.user.id, generated: !provided },
    });
    await logUserActivity({
      userId: id,
      shopId: target.shop_id,
      eventType: 'ADMIN_PASSWORD_RESET',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/accounts/${id}/reset-password`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `إعادة تعيين كلمة مرور ${target.full_name} من المدير العام`,
      details: { reset_by: req.user.id },
    });

    return res.json({
      success: true,
      data: { temporary_password: newPassword, generated: !provided },
      message: 'تم تعيين كلمة المرور الجديدة وإنهاء جلسات الحساب',
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/admin/sessions ──────────────────────────────────────────────────
export async function listSessions(req, res) {
  try {
    const { status = 'all', role = 'all', user_id = '', search = '', limit = 150, offset = 0 } = req.query;

    const [sessionsRes, usersRes, shopsRes] = await Promise.all([
      safeSelectAll('user_sessions', '*', 'created_at', 2000),
      safeSelectAll('users', 'id, email, full_name, phone, role, shop_id, is_banned, banned_until', 'created_at', 2000)
        .catch(async () => safeSelectAll('users', 'id, email, full_name, phone, role, shop_id', 'created_at', 2000)),
      safeSelectAll('shops', 'id, name, name_ar', 'created_at', 500),
    ]);

    const userMap = new Map(usersRes.data.map((u) => [u.id, u]));
    const shopMap = new Map(shopsRes.data.map((s) => [s.id, s]));

    let rows = sessionsRes.data.map((s) => {
      const u = userMap.get(s.user_id) || null;
      const classified = classifySession(s, u);
      return {
        ...classified,
        shop: u?.shop_id ? shopMap.get(u.shop_id) || null : null,
      };
    });

    if (user_id) rows = rows.filter((r) => r.user_id === user_id);
    if (role && role !== 'all') rows = rows.filter((r) => r.user?.role === role);
    if (status === 'online') rows = rows.filter((r) => r.status === 'ONLINE');
    else if (status === 'active') rows = rows.filter((r) => r.status === 'ONLINE' || r.status === 'ACTIVE');
    else if (status === 'closed') rows = rows.filter((r) => ['EXITED', 'KICKED', 'BANNED', 'EXPIRED'].includes(r.status));

    const q = String(search || '').trim().toLowerCase();
    if (q) {
      rows = rows.filter((r) =>
        [
          r.user?.full_name,
          r.user?.email,
          r.ip_address,
          r.current_path,
          r.parsed_device?.browser,
          r.parsed_device?.os,
          r.revoke_reason,
          r.shop?.name,
          r.shop?.name_ar,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    const total = rows.length;
    const lim = Math.min(300, Math.max(1, Number(limit) || 150));
    const off = Math.max(0, Number(offset) || 0);

    return res.json({
      success: true,
      data: rows.slice(off, off + lim),
      meta: { total, limit: lim, offset: off },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/sessions/:sessionId/revoke ───────────────────────────────
export async function revokeSessionById(req, res) {
  try {
    const { sessionId } = req.params;
    const { data: session } = await supabase
      .from('user_sessions')
      .select('id, user_id')
      .eq('id', sessionId)
      .maybeSingle();
    if (!session) return res.status(404).json({ success: false, error: 'الجلسة غير موجودة' });

    const nowIso = new Date().toISOString();
    let { error } = await supabase
      .from('user_sessions')
      .update({
        is_revoked: true,
        revoked_at: nowIso,
        revoke_reason: 'admin_force_logout',
        revoked_by: req.user.id,
      })
      .eq('id', sessionId);

    if (error && isMissingSchemaError(error)) {
      ({ error } = await supabase.from('user_sessions').update({ is_revoked: true }).eq('id', sessionId));
    }
    if (error) throw error;

    await logUserActivity({
      userId: session.user_id,
      sessionId,
      eventType: 'ADMIN_SESSION_REVOKED',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/sessions/${sessionId}/revoke`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: 'إنهاء جلسة محددة من قبل المدير العام',
    });

    return res.json({ success: true, message: 'تم إنهاء الجلسة بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/admin/activity ──────────────────────────────────────────────────
export async function listActivityLogs(req, res) {
  try {
    const {
      category = 'all',
      event_type = '',
      user_id = '',
      shop_id = '',
      role = 'all',
      search = '',
      date_from = '',
      date_to = '',
      limit = 150,
      offset = 0,
    } = req.query;

    const [actRes, secRes, usersRes, shopsRes] = await Promise.all([
      safeSelectAll('user_activity_logs', '*', 'created_at', 1500),
      safeSelectAll('security_logs', '*', 'created_at', 1000),
      safeSelectAll('users', 'id, email, full_name, phone, role, shop_id', 'created_at', 2000),
      safeSelectAll('shops', 'id, name, name_ar', 'created_at', 500),
    ]);

    const userMap = new Map(usersRes.data.map((u) => [u.id, u]));
    const shopMap = new Map(shopsRes.data.map((s) => [s.id, s]));

    let combined = [];
    if (actRes.data.length > 0) {
      combined = actRes.data.map((e) => ({ ...e, source: 'activity' }));
      // Include failed logins / PIN lockouts from security_logs that aren't in user_activity_logs
      const actKeys = new Set(actRes.data.map((e) => `${e.user_id || ''}:${e.event_type}:${String(e.created_at).slice(0, 19)}`));
      for (const s of secRes.data) {
        const k = `${s.user_id || ''}:${s.event_type}:${String(s.created_at).slice(0, 19)}`;
        if (['LOGIN_FAILED', 'PIN_LOCKED', 'PIN_VERIFY_FAILED', 'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED'].includes(s.event_type) && !actKeys.has(k)) {
          combined.push({
            id: s.id,
            user_id: s.user_id,
            shop_id: s.shop_id,
            event_type: s.event_type,
            category: 'security',
            ip_address: s.ip_address,
            user_agent: s.user_agent,
            summary: s.event_type,
            details: s.details,
            created_at: s.created_at,
            source: 'security',
          });
        }
      }
    } else {
      combined = secRes.data.map((s) => ({
        id: s.id,
        user_id: s.user_id,
        shop_id: s.shop_id,
        event_type: s.event_type,
        category: s.event_type?.includes('LOGIN') || s.event_type?.includes('LOGOUT') ? 'auth' : 'security',
        ip_address: s.ip_address,
        user_agent: s.user_agent,
        summary: s.event_type,
        details: s.details,
        created_at: s.created_at,
        source: 'security',
      }));
    }

    combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    let enriched = combined.map((evt) => {
      const u = evt.user_id ? userMap.get(evt.user_id) : null;
      const sh = evt.shop_id ? shopMap.get(evt.shop_id) : null;
      return {
        ...evt,
        user: u ? sanitizeUser(u) : null,
        shop: sh ? { id: sh.id, name: sh.name, name_ar: sh.name_ar } : null,
        parsed_device: parseUserAgent(evt.user_agent),
      };
    });

    if (category && category !== 'all') enriched = enriched.filter((e) => e.category === category);
    if (event_type) enriched = enriched.filter((e) => e.event_type === event_type);
    if (user_id) enriched = enriched.filter((e) => e.user_id === user_id);
    if (shop_id) enriched = enriched.filter((e) => e.shop_id === shop_id);
    if (role && role !== 'all') enriched = enriched.filter((e) => e.user?.role === role);
    if (date_from) enriched = enriched.filter((e) => String(e.created_at).slice(0, 10) >= date_from);
    if (date_to) enriched = enriched.filter((e) => String(e.created_at).slice(0, 10) <= date_to);

    const q = String(search || '').trim().toLowerCase();
    if (q) {
      enriched = enriched.filter((e) =>
        [
          e.event_type,
          e.summary,
          e.path,
          e.ip_address,
          e.user?.full_name,
          e.user?.email,
          e.shop?.name,
          e.shop?.name_ar,
          JSON.stringify(e.details || {}),
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      );
    }

    const total = enriched.length;
    const lim = Math.min(300, Math.max(1, Number(limit) || 150));
    const off = Math.max(0, Number(offset) || 0);

    return res.json({
      success: true,
      data: enriched.slice(off, off + lim),
      meta: { total, limit: lim, offset: off },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/admin/shops ─────────────────────────────────────────────────────
export async function listShops(req, res) {
  try {
    const [shopsRes, usersRes, barbersRes, appointmentsRes, transactionsRes, expensesRes] = await Promise.all([
      safeSelectAll('shops', '*', 'created_at', 500),
      safeSelectAll('users', 'id, shop_id, full_name, email, phone, role, is_banned', 'created_at', 2000)
        .catch(async () => safeSelectAll('users', 'id, shop_id, full_name, email, phone, role', 'created_at', 2000)),
      safeSelectAll('barbers', 'id, shop_id, is_active', 'created_at', 2000),
      safeSelectAll('appointments', 'id, shop_id, status, total_price', 'created_at', 3000),
      safeSelectAll('transactions', 'id, shop_id, service_price_snapshot, shop_share, commission_amount, is_void', 'transaction_date', 3000),
      safeSelectAll('expenses', 'id, shop_id, amount, is_void', 'created_at', 2000),
    ]);

    const ownersByShop = new Map();
    const staffCountByShop = new Map();
    for (const u of usersRes.data) {
      if (!u.shop_id) continue;
      staffCountByShop.set(u.shop_id, (staffCountByShop.get(u.shop_id) || 0) + 1);
      if (u.role === 'owner' && !ownersByShop.has(u.shop_id)) {
        ownersByShop.set(u.shop_id, sanitizeUser(u));
      }
    }

    const enriched = shopsRes.data.map((shop) => {
      const shopBarbers = barbersRes.data.filter((b) => b.shop_id === shop.id);
      const shopAppts = appointmentsRes.data.filter((a) => a.shop_id === shop.id);
      const shopTx = transactionsRes.data.filter((t) => t.shop_id === shop.id && !t.is_void);
      const shopExp = expensesRes.data.filter((e) => e.shop_id === shop.id && !e.is_void);

      return {
        id: shop.id,
        name: shop.name,
        name_ar: shop.name_ar,
        slug: shop.slug,
        phone: shop.phone,
        address: shop.address,
        working_hours: shop.working_hours,
        is_active: shop.is_active !== false,
        suspended_at: shop.suspended_at || null,
        suspended_reason: shop.suspended_reason || null,
        pin_enabled: shop.pin_enabled,
        created_at: shop.created_at,
        owner: ownersByShop.get(shop.id) || null,
        staff_users_count: staffCountByShop.get(shop.id) || 0,
        barbers_count: shopBarbers.length,
        appointments_count: shopAppts.length,
        transactions_count: shopTx.length,
        total_revenue: sumDecimal(shopTx.map((t) => t.service_price_snapshot || 0)),
        total_expenses: sumDecimal(shopExp.map((e) => e.amount || 0)),
      };
    });

    return res.json({ success: true, data: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/shops/:id/suspend ────────────────────────────────────────
export async function suspendShop(req, res) {
  try {
    const { id } = req.params;
    const { reason = '' } = req.body || {};

    const { data: shop } = await supabase.from('shops').select('id, name, name_ar, is_active').eq('id', id).maybeSingle();
    if (!shop) return res.status(404).json({ success: false, error: 'الصالون غير موجود' });

    const nowIso = new Date().toISOString();
    const cleanReason = String(reason || '').trim() || 'تعليق مؤقت من إدارة المنصة';

    let { data: updated, error } = await supabase
      .from('shops')
      .update({
        is_active: false,
        suspended_at: nowIso,
        suspended_reason: cleanReason,
        suspended_by: req.user.id,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error && isMissingSchemaError(error)) {
      ({ data: updated, error } = await supabase
        .from('shops')
        .update({ is_active: false, updated_at: nowIso })
        .eq('id', id)
        .select('*')
        .single());
    }
    if (error) throw error;

    // Kick all staff sessions for this shop
    const { data: shopUsers } = await supabase.from('users').select('id').eq('shop_id', id);
    for (const u of shopUsers || []) {
      await supabase.from('user_sessions').update({ is_revoked: true }).eq('user_id', u.id).eq('is_revoked', false);
      realtimeHub.disconnectUser(u.id, 'shop_suspended');
    }

    await logUserActivity({
      userId: req.user.id,
      shopId: id,
      eventType: 'SHOP_SUSPENDED',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/shops/${id}/suspend`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تعليق صالون: ${shop.name_ar || shop.name}`,
      details: { reason: cleanReason },
    });

    return res.json({ success: true, data: updated, message: 'تم تعليق الصالون وإنهاء جلسات طاقمه' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/shops/:id/activate ───────────────────────────────────────
export async function activateShop(req, res) {
  try {
    const { id } = req.params;
    const { data: shop } = await supabase.from('shops').select('id, name, name_ar').eq('id', id).maybeSingle();
    if (!shop) return res.status(404).json({ success: false, error: 'الصالون غير موجود' });

    const nowIso = new Date().toISOString();
    let { data: updated, error } = await supabase
      .from('shops')
      .update({
        is_active: true,
        suspended_at: null,
        suspended_reason: null,
        suspended_by: null,
        updated_at: nowIso,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error && isMissingSchemaError(error)) {
      ({ data: updated, error } = await supabase
        .from('shops')
        .update({ is_active: true, updated_at: nowIso })
        .eq('id', id)
        .select('*')
        .single());
    }
    if (error) throw error;

    await logUserActivity({
      userId: req.user.id,
      shopId: id,
      eventType: 'SHOP_ACTIVATED',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/shops/${id}/activate`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `إعادة تفعيل صالون: ${shop.name_ar || shop.name}`,
    });

    return res.json({ success: true, data: updated, message: 'تم تفعيل الصالون بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/admin/shops/:id/enter ──────────────────────────────────────────
// Validates the shop and records that the Super Admin took control of it. The
// actual control happens through the `x-act-as-shop` header (see auth middleware).
export async function enterShop(req, res) {
  try {
    const { id } = req.params;
    const { data: shop } = await supabase.from('shops').select('id, name, name_ar, slug, is_active').eq('id', id).maybeSingle();
    if (!shop) return res.status(404).json({ success: false, error: 'الصالون غير موجود' });

    await logUserActivity({
      userId: req.user.id,
      shopId: id,
      sessionId: req.session?.id || null,
      eventType: 'ADMIN_ENTER_SHOP',
      category: 'moderation',
      method: 'POST',
      path: `/api/admin/shops/${id}/enter`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `دخول المدير العام للتحكم في صالون: ${shop.name_ar || shop.name}`,
    });

    return res.json({ success: true, data: shop });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── PATCH /api/admin/shops/:id ───────────────────────────────────────────────
export async function updateShopByAdmin(req, res) {
  try {
    const { id } = req.params;
    const { data: shop } = await supabase.from('shops').select('id, name, name_ar').eq('id', id).maybeSingle();
    if (!shop) return res.status(404).json({ success: false, error: 'الصالون غير موجود' });

    const updates = {};
    for (const field of ['name', 'name_ar', 'phone', 'address', 'working_hours']) {
      if (req.body?.[field] === undefined) continue;
      const clean = String(req.body[field] ?? '').trim();
      if (clean.length > 200) return res.status(400).json({ success: false, error: 'القيمة طويلة جداً' });
      updates[field] = clean;
    }
    if (updates.name !== undefined && updates.name.length < 2) {
      return res.status(400).json({ success: false, error: 'اسم الصالون قصير جداً' });
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, error: 'لا توجد تغييرات لحفظها' });
    }
    updates.updated_at = new Date().toISOString();

    const { data: updated, error } = await supabase.from('shops').update(updates).eq('id', id).select('*').single();
    if (error) throw error;

    const { updated_at: _ignored, ...changed } = updates;
    await logUserActivity({
      userId: req.user.id,
      shopId: id,
      eventType: 'SHOP_UPDATED_BY_ADMIN',
      category: 'moderation',
      method: 'PATCH',
      path: `/api/admin/shops/${id}`,
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تعديل بيانات صالون: ${shop.name_ar || shop.name}`,
      details: { changed },
    });

    return res.json({ success: true, data: updated, message: 'تم حفظ بيانات الصالون' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/admin/data ──────────────────────────────────────────────────────
export async function getPlatformDataExplorer(req, res) {
  try {
    const [
      usersRes,
      shopsRes,
      appointmentsRes,
      transactionsRes,
      expensesRes,
      auditRes,
    ] = await Promise.all([
      safeSelectAll('users', '*', 'created_at', 2000),
      safeSelectAll('shops', 'id, name, name_ar, slug, is_active', 'created_at', 500),
      supabase
        .from('appointments')
        .select('*, barbers(id, name, name_ar), services(id, name, name_ar, price)')
        .order('created_at', { ascending: false })
        .limit(150),
      supabase
        .from('transactions')
        .select('*, barbers(id, name, name_ar), services(id, name, name_ar)')
        .order('transaction_date', { ascending: false })
        .limit(150),
      supabase
        .from('expenses')
        .select('*, expense_categories(name, name_ar)')
        .order('created_at', { ascending: false })
        .limit(100),
      safeSelectAll('audit_log', '*', 'created_at', 150),
    ]);

    const shopMap = new Map(shopsRes.data.map((s) => [s.id, s]));
    const userMap = new Map(usersRes.data.map((u) => [u.id, u]));

    // Build customer intelligence directory (both registered customers & guest bookings)
    const customerMap = new Map();
    for (const u of usersRes.data.filter((x) => x.role === 'customer')) {
      customerMap.set(`user:${u.id}`, {
        key: `user:${u.id}`,
        user_id: u.id,
        full_name: u.full_name,
        email: u.email,
        phone: u.phone || '',
        is_registered: true,
        is_banned: isUserCurrentlyBanned(u),
        ban_reason: u.ban_reason || null,
        last_login_at: u.last_login_at,
        last_seen_at: u.last_seen_at || u.last_login_at,
        bookings_count: 0,
        completed_count: 0,
        cancelled_count: 0,
        total_spent: 0,
        last_booking_at: null,
        shops_visited: new Set(),
      });
    }

    const appts = (appointmentsRes.data || []).map((a) => {
      const custKey = a.customer_id ? `user:${a.customer_id}` : `guest:${a.customer_phone || a.customer_name}`;
      if (!customerMap.has(custKey)) {
        customerMap.set(custKey, {
          key: custKey,
          user_id: null,
          full_name: a.customer_name,
          email: null,
          phone: a.customer_phone || '',
          is_registered: false,
          is_banned: false,
          ban_reason: null,
          last_login_at: null,
          last_seen_at: null,
          bookings_count: 0,
          completed_count: 0,
          cancelled_count: 0,
          total_spent: 0,
          last_booking_at: null,
          shops_visited: new Set(),
        });
      }
      const entry = customerMap.get(custKey);
      entry.bookings_count += 1;
      if (a.status === 'completed') entry.completed_count += 1;
      if (a.status === 'cancelled') entry.cancelled_count += 1;
      if (a.status !== 'cancelled') entry.total_spent = Number((entry.total_spent + Number(a.total_price || 0)).toFixed(3));
      if (!entry.last_booking_at || new Date(a.created_at) > new Date(entry.last_booking_at)) {
        entry.last_booking_at = a.created_at;
      }
      const sh = shopMap.get(a.shop_id);
      if (sh) entry.shops_visited.add(sh.name_ar || sh.name);

      return {
        ...a,
        shop: sh || null,
        customer_user: a.customer_id ? sanitizeUser(userMap.get(a.customer_id)) : null,
      };
    });

    const customers = Array.from(customerMap.values())
      .map((c) => ({ ...c, shops_visited: Array.from(c.shops_visited) }))
      .sort((a, b) => b.bookings_count - a.bookings_count || new Date(b.last_booking_at || 0).getTime() - new Date(a.last_booking_at || 0).getTime());

    const transactions = (transactionsRes.data || []).map((t) => ({
      ...t,
      shop: shopMap.get(t.shop_id) || null,
    }));

    const expenses = (expensesRes.data || []).map((e) => ({
      ...e,
      shop: shopMap.get(e.shop_id) || null,
    }));

    const auditLogs = auditRes.data.map((a) => ({
      ...a,
      actor: a.performed_by ? sanitizeUser(userMap.get(a.performed_by)) : null,
    }));

    return res.json({
      success: true,
      data: {
        customers,
        appointments: appts,
        transactions,
        expenses,
        audit_logs: auditLogs,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
