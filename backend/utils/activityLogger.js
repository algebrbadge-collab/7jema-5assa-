import { v4 as uuidv4 } from 'uuid';
import supabase from '../config/supabase.js';
import { realtimeHub } from '../realtime/hub.js';

// Throttle map for session heartbeat updates (sessionId -> timestamp)
const lastSessionTouch = new Map();
const TOUCH_INTERVAL_MS = 30_000;

export function parseUserAgent(uaRaw) {
  const ua = String(uaRaw || '');
  if (!ua || ua === 'unknown') {
    return { browser: 'Unknown', os: 'Unknown', device: 'Unknown', raw: ua };
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/curl|postman|insomnia/i.test(ua)) browser = 'API Client';

  let os = 'Unknown OS';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let device = 'Desktop';
  if (/iPad|Tablet/i.test(ua)) device = 'Tablet';
  else if (/Mobile|Android|iPhone|iPod/i.test(ua)) device = 'Mobile';

  return { browser, os, device, raw: ua };
}

export function isMissingSchemaError(err) {
  const msg = String(err?.message || '');
  return (
    err?.code === '42P01' ||
    err?.code === '42703' ||
    err?.code === 'PGRST204' ||
    err?.code === 'PGRST205' ||
    /does not exist|Could not find the|column .* of relation/i.test(msg)
  );
}

/**
 * Append a user/customer activity event to user_activity_logs (falling back gracefully
 * if migration 007 hasn't been applied yet) and push a live update to Super Admins.
 */
export async function logUserActivity({
  userId = null,
  shopId = null,
  sessionId = null,
  eventType,
  category = 'activity',
  method = null,
  path = null,
  statusCode = null,
  ipAddress = null,
  userAgent = null,
  summary = null,
  details = {},
}) {
  const now = new Date().toISOString();
  const payload = {
    id: uuidv4(),
    user_id: userId,
    shop_id: shopId,
    session_id: sessionId,
    event_type: eventType,
    category,
    method,
    path,
    status_code: statusCode,
    ip_address: ipAddress || 'unknown',
    user_agent: userAgent || 'unknown',
    summary,
    details: details || {},
    created_at: now,
  };

  try {
    realtimeHub.publishAdmin({
      resource: 'admin_activity',
      action: 'created',
      event_type: eventType,
      category,
      user_id: userId,
      shop_id: shopId,
      summary,
      data: {
        id: payload.id,
        event_type: eventType,
        category,
        user_id: userId,
        shop_id: shopId,
        path,
        ip_address: payload.ip_address,
        summary,
        details: payload.details,
        created_at: now,
      },
      at: now,
    });
  } catch {
    // Non-fatal
  }

  try {
    const { error } = await supabase.from('user_activity_logs').insert(payload);
    if (error && !isMissingSchemaError(error)) {
      console.error('[ActivityLog] Insert failed:', error.message);
    }
  } catch (err) {
    if (!isMissingSchemaError(err)) {
      console.error('[ActivityLog] Unexpected error:', err.message);
    }
  }
}

/**
 * Throttled update of session last_active_at, current_path, and user last_seen_at.
 */
export function touchSessionActivity(userId, sessionId, { ipAddress = null, userAgent = null, currentPath = null, force = false } = {}) {
  if (!userId || !sessionId) return;
  const nowMs = Date.now();
  const prev = lastSessionTouch.get(sessionId) || 0;
  if (!force && nowMs - prev < TOUCH_INTERVAL_MS) return;

  lastSessionTouch.set(sessionId, nowMs);
  if (lastSessionTouch.size > 5000) {
    const cutoff = nowMs - TOUCH_INTERVAL_MS * 4;
    for (const [key, ts] of lastSessionTouch.entries()) {
      if (ts < cutoff) lastSessionTouch.delete(key);
    }
  }

  const nowIso = new Date(nowMs).toISOString();

  void (async () => {
    try {
      const sessionPatch = { last_active_at: nowIso };
      if (currentPath) sessionPatch.current_path = String(currentPath).slice(0, 200);
      if (ipAddress) sessionPatch.ip_address = String(ipAddress).slice(0, 100);

      const { error: sessErr } = await supabase
        .from('user_sessions')
        .update(sessionPatch)
        .eq('id', sessionId)
        .eq('user_id', userId);

      if (sessErr && isMissingSchemaError(sessErr)) {
        await supabase
          .from('user_sessions')
          .update({ last_active_at: nowIso })
          .eq('id', sessionId)
          .eq('user_id', userId);
      }

      const userPatch = { last_seen_at: nowIso };
      if (ipAddress) userPatch.last_ip = String(ipAddress).slice(0, 100);
      if (userAgent) userPatch.last_user_agent = String(userAgent).slice(0, 400);

      const { error: userErr } = await supabase
        .from('users')
        .update(userPatch)
        .eq('id', userId);

      if (userErr && isMissingSchemaError(userErr)) {
        // Migration 007 not applied yet; silently ignore optional columns
      }
    } catch {
      // Non-fatal background heartbeat
    }
  })();
}

function classifyMutation(method, fullPath) {
  const p = fullPath.toLowerCase();
  if (p.startsWith('/api/appointments')) {
    if (method === 'POST') return { eventType: 'APPOINTMENT_CREATED', category: 'booking', summary: 'حجز موعد جديد' };
    if (p.includes('/status')) return { eventType: 'APPOINTMENT_STATUS_UPDATED', category: 'booking', summary: 'تحديث حالة موعد' };
    return { eventType: 'APPOINTMENT_UPDATED', category: 'booking', summary: 'تعديل موعد' };
  }
  if (p.startsWith('/api/transactions') || p.startsWith('/api/quick-entry')) {
    if (p.includes('/void')) return { eventType: 'TRANSACTION_VOIDED', category: 'finance', summary: 'إلغاء معاملة مالية' };
    if (method === 'POST') return { eventType: 'TRANSACTION_CREATED', category: 'finance', summary: 'تسجيل خدمة / معاملة مالية' };
    return { eventType: 'TRANSACTION_UPDATED', category: 'finance', summary: 'تحديث معاملة' };
  }
  if (p.startsWith('/api/expenses')) {
    if (p.includes('/void')) return { eventType: 'EXPENSE_VOIDED', category: 'finance', summary: 'إلغاء مصروف' };
    if (method === 'POST') return { eventType: 'EXPENSE_CREATED', category: 'finance', summary: 'تسجيل مصروف جديد' };
    return { eventType: 'EXPENSE_UPDATED', category: 'finance', summary: 'تحديث مصروف' };
  }
  if (p.startsWith('/api/settlements')) {
    if (p.includes('/void')) return { eventType: 'SETTLEMENT_VOIDED', category: 'finance', summary: 'إلغاء دفعة تسوية' };
    return { eventType: 'SETTLEMENT_PAID', category: 'finance', summary: 'تسجيل تسوية / دفعة لحلاق' };
  }
  if (p.startsWith('/api/barbers')) {
    return { eventType: `BARBER_${method}`, category: 'shop', summary: method === 'POST' ? 'إضافة حلاق' : 'تحديث بيانات حلاق' };
  }
  if (p.startsWith('/api/services')) {
    return { eventType: `SERVICE_${method}`, category: 'shop', summary: method === 'POST' ? 'إضافة خدمة' : 'تحديث خدمة' };
  }
  if (p.startsWith('/api/invitations')) {
    return { eventType: `INVITATION_${method}`, category: 'shop', summary: 'إدارة دعوة حلاق' };
  }
  if (p.startsWith('/api/settings') || p.startsWith('/api/auth/shop-profile')) {
    return { eventType: 'SETTINGS_UPDATED', category: 'shop', summary: 'تحديث إعدادات الصالون' };
  }
  if (p.startsWith('/api/auth/profile')) {
    return { eventType: 'PROFILE_UPDATED', category: 'account', summary: 'تحديث الملف الشخصي' };
  }
  return null;
}

/**
 * Middleware that records key user & customer actions (bookings, transactions,
 * expenses, settlements, profile changes) into user_activity_logs.
 */
export function activityTrackerMiddleware(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();

  const fullPath = String(req.originalUrl || '').split('?')[0];
  // Auth endpoints & admin endpoints log their own rich structured events
  if (
    fullPath.startsWith('/api/auth/login') ||
    fullPath.startsWith('/api/auth/logout') ||
    fullPath.startsWith('/api/auth/register') ||
    fullPath.startsWith('/api/auth/activity') ||
    fullPath.startsWith('/api/auth/refresh') ||
    fullPath.startsWith('/api/admin')
  ) {
    return next();
  }

  const classified = classifyMutation(req.method, fullPath);
  if (!classified) return next();

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      if (res.statusCode >= 200 && res.statusCode < 300 && body?.success !== false) {
        const record = Array.isArray(body?.data) ? body.data[0] : body?.data;
        const shopId = req.user?.shop_id || record?.shop_id || null;
        void logUserActivity({
          userId: req.user?.id || null,
          shopId,
          sessionId: req.session?.id || null,
          eventType: classified.eventType,
          category: classified.category,
          method: req.method,
          path: fullPath,
          statusCode: res.statusCode,
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
          summary: req.realUser ? `[المدير العام] ${classified.summary}` : classified.summary,
          details: {
            role: req.user?.role || 'guest',
            ...(req.realUser ? { acting_admin: true, admin_id: req.realUser.id, admin_name: req.realUser.full_name } : {}),
            record_id: record?.id || req.params?.id || null,
            status: record?.status || req.body?.status || null,
            amount: record?.total_price ?? record?.service_price_snapshot ?? record?.amount ?? null,
            customer_name: record?.customer_name || req.body?.customer_name || null,
          },
        });
      }
    } catch {
      // Never break response serialization
    }
    return originalJson(body);
  };

  next();
}
