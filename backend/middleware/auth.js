import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import supabase from '../config/supabase.js';
import { isMissingSchemaError, touchSessionActivity } from '../utils/activityLogger.js';

export const JWT_SECRET = process.env.JWT_SECRET;
const JWT_ISSUER = 'ajjem-api';
const JWT_AUDIENCE = 'ajjem-client';

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters.');
}

// ─── Generate JWT Token ───────────────────────────────────────────────────────
export function generateToken(user, expiresIn = '7d', sessionId = randomUUID()) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      shop_id: user.shop_id,
      full_name: user.full_name,
      barber_id: user.barber_id || null,
      sid: sessionId,
    },
    JWT_SECRET,
    { expiresIn, issuer: JWT_ISSUER, audience: JWT_AUDIENCE, algorithm: 'HS256' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function hashesMatch(left, right) {
  if (!left || !right || left.length !== right.length) return false;
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
}

export async function createSession(user, req) {
  const sessionId = randomUUID();
  const token = generateToken(user, '7d', sessionId);
  const decoded = verifyToken(token);
  const { error } = await supabase.from('user_sessions').insert({
    id: sessionId,
    user_id: user.id,
    token_hash: tokenHash(token),
    device_info: req?.headers?.['user-agent'] || 'Browser',
    ip_address: req?.ip || null,
    last_active_at: new Date().toISOString(),
    expires_at: new Date(decoded.exp * 1000).toISOString(),
    is_revoked: false,
  });
  if (error) throw error;
  return token;
}

export function isUserCurrentlyBanned(user) {
  if (!user || !user.is_banned) return false;
  if (user.banned_until) {
    const untilMs = new Date(user.banned_until).getTime();
    if (Number.isFinite(untilMs) && untilMs <= Date.now()) {
      return false;
    }
  }
  return true;
}

async function fetchAuthUser(userId) {
  const extendedCols = 'id, email, full_name, phone, role, shop_id, barber_id, is_verified, is_banned, banned_at, banned_until, ban_reason';
  const baseCols = 'id, email, full_name, phone, role, shop_id, barber_id, is_verified';

  let { data: user, error: userError } = await supabase
    .from('users')
    .select(extendedCols)
    .eq('id', userId)
    .maybeSingle();

  if (userError && isMissingSchemaError(userError)) {
    ({ data: user, error: userError } = await supabase
      .from('users')
      .select(baseCols)
      .eq('id', userId)
      .maybeSingle());
  }

  return { user, userError };
}

async function attachSession(req, token) {
  const decoded = verifyToken(token);
  if (!decoded.id || !decoded.sid) {
    const error = new Error('Invalid session');
    error.status = 401;
    throw error;
  }

  const { data: session, error: sessionError } = await supabase
    .from('user_sessions')
    .select('id, user_id, token_hash, expires_at, is_revoked')
    .eq('id', decoded.sid)
    .eq('user_id', decoded.id)
    .maybeSingle();
  if (sessionError) {
    sessionError.status = 503;
    throw sessionError;
  }

  if (
    !session || session.is_revoked || new Date(session.expires_at).getTime() <= Date.now() ||
    !hashesMatch(session.token_hash, tokenHash(token))
  ) {
    const error = new Error('Invalid or revoked session');
    error.status = 401;
    throw error;
  }

  const { user, userError } = await fetchAuthUser(decoded.id);
  if (userError) {
    userError.status = 503;
    throw userError;
  }
  if (!user || !user.is_verified) {
    const error = new Error('Inactive account');
    error.status = 401;
    throw error;
  }

  if (isUserCurrentlyBanned(user)) {
    const error = new Error(
      user.ban_reason
        ? `تم حظر هذا الحساب: ${user.ban_reason}`
        : 'تم حظر هذا الحساب من قبل إدارة المنصة'
    );
    error.status = 403;
    error.code = 'ACCOUNT_BANNED';
    error.ban_reason = user.ban_reason || null;
    error.banned_until = user.banned_until || null;
    throw error;
  }

  // Auto-lift expired temporary bans
  if (user.is_banned && user.banned_until && new Date(user.banned_until).getTime() <= Date.now()) {
    user.is_banned = false;
    void supabase
      .from('users')
      .update({ is_banned: false, banned_at: null, banned_until: null, ban_reason: null, banned_by: null })
      .eq('id', user.id);
  }

  req.user = user;
  req.session = session;
  req.authToken = token;

  await applyShopImpersonation(req);

  touchSessionActivity(user.id, session.id, {
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

// ─── Super Admin "control a shop" mode ─────────────────────────────────────────
// A Super Admin can operate any shop exactly like its owner by sending the
// `x-act-as-shop: <shopId>` header. The admin's identity (id, email, name)
// is kept so every write is attributed to the admin, and the original account
// stays available on `req.realUser`. Admin-only and account/credential routes
// are never impersonated.
const ACT_AS_HEADER = 'x-act-as-shop';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMPERSONATION_AUTH_ALLOW = /^\/api\/auth\/(me|realtime-token)\/?$/;

function impersonationAllowedForPath(originalUrl) {
  const pathname = String(originalUrl || '').split('?')[0];
  if (pathname.startsWith('/api/admin')) return false;
  if (pathname.startsWith('/api/auth/')) return IMPERSONATION_AUTH_ALLOW.test(pathname);
  return true;
}

export async function applyShopImpersonation(req) {
  const shopId = String(req.headers?.[ACT_AS_HEADER] || '').trim();
  if (!shopId || req.user?.role !== 'admin') return;
  if (!UUID_RE.test(shopId) || !impersonationAllowedForPath(req.originalUrl)) return;

  const { data: shop, error } = await supabase
    .from('shops')
    .select('id, name, name_ar, slug, is_active')
    .eq('id', shopId)
    .maybeSingle();
  if (error || !shop) return;

  req.realUser = req.user;
  req.actingAsShop = shop;
  req.user = { ...req.user, role: 'owner', shop_id: shop.id, barber_id: null, acting_admin: true };
}

// ─── Global Auth Resolver Middleware ─────────────────────────────────────────
// Decodes JWT if present without rejecting optional routes
export async function resolveAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      await attachSession(req, token);
    } catch (error) {
      req.user = null;
      req.session = null;
      if (error.code === 'ACCOUNT_BANNED') {
        return res.status(403).json({
          success: false,
          banned: true,
          ban_reason: error.ban_reason,
          banned_until: error.banned_until,
          error: error.message,
        });
      }
      if (error.status === 503) {
        return res.status(503).json({ success: false, error: 'تعذر التحقق من الجلسة حالياً' });
      }
    }
  }
  next();
}

// ─── Authenticate Middleware (Strict) ─────────────────────────────────────────
export async function authenticate(req, res, next) {
  if (req.user && req.session) return next();
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'غير مصرّح: يرجى تسجيل الدخول أولاً' });
  }

  const token = authHeader.split(' ')[1];
  try {
    await attachSession(req, token);
    return next();
  } catch (err) {
    if (err.code === 'ACCOUNT_BANNED') {
      return res.status(403).json({
        success: false,
        banned: true,
        ban_reason: err.ban_reason,
        banned_until: err.banned_until,
        error: err.message,
      });
    }
    if (err.status === 503) {
      return res.status(503).json({ success: false, error: 'تعذر التحقق من الجلسة حالياً' });
    }
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول' });
    }
    return res.status(401).json({ success: false, error: 'رمز الدخول غير صالح' });
  }
}

// ─── Role Authorization Middleware ────────────────────────────────────────────
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'غير مصرّح' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'صلاحيات غير كافية: ليس لديك إذن للوصول إلى هذه الخاصية',
      });
    }
    next();
  };
}

const publicApiRoutes = [
  ['GET', /^\/api\/health\/?$/],
  ['POST', /^\/api\/auth\/(register-owner|register-customer|login|forgot-password|reset-password)\/?$/],
  ['GET', /^\/api\/appointments\/available-slots\/?$/],
  ['POST', /^\/api\/appointments\/?$/],
  ['GET', /^\/api\/(barbers|services)\/?$/],
  ['GET', /^\/api\/invitations\/verify\/[^/]+\/?$/],
  ['POST', /^\/api\/invitations\/accept\/[^/]+\/?$/],
  ['POST', /^\/api\/invitations\/[^/]+\/accept\/?$/],
  ['GET', /^\/api\/public\/shops\/[^/]+\/?$/],
  ['GET', /^\/api\/realtime\/public\/[^/]+\/?$/],
];

export function isPublicApiRequest(method, originalUrl) {
  const pathname = String(originalUrl || '').split('?')[0];
  return publicApiRoutes.some(([allowedMethod, route]) => allowedMethod === method && route.test(pathname));
}

export function requireAuthentication(req, res, next) {
  if (isPublicApiRequest(req.method, req.originalUrl)) return next();
  return authenticate(req, res, next);
}

// ─── Personal Security PIN Verification Middleware ────────────────────────────
export function requirePin(actionType = 'require_for_reports') {
  return async (req, res, next) => {
    try {
      // A Super Admin controlling a shop is already fully authorised (and audited).
      if (req.realUser?.role === 'admin') return next();
      const shopId = getActiveShopId(req);
      if (!shopId) {
        return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
      }

      // Check shop PIN status
      const { data: shop } = await supabase
        .from('shops')
        .select('id, pin_hash, pin_enabled, pin_settings')
        .eq('id', shopId)
        .single();

      if (!shop || !shop.pin_enabled || !shop.pin_hash) {
        return next();
      }

      const settings = shop.pin_settings || {};
      if (settings[actionType] === false) {
        return next();
      }

      // Check for valid PIN clearance token in header
      const pinToken = req.headers['x-pin-token'];
      if (!pinToken) {
        return res.status(403).json({
          success: false,
          require_pin: true,
          error: 'رمز الأمان PIN مطلوب لتأكيد هذه العملية الحساسة',
        });
      }

      try {
        const decodedPin = verifyToken(pinToken);
        if (
          decodedPin.shop_id !== shopId || decodedPin.purpose !== 'pin_clearance' ||
          decodedPin.user_id !== req.user?.id
        ) {
          return res.status(403).json({
            success: false,
            require_pin: true,
            error: 'رمز الأمان PIN غير صالح لهذا الصالون',
          });
        }
        next();
      } catch {
        return res.status(403).json({
          success: false,
          require_pin: true,
          error: 'انتهت صلاحية جلسة رمز الأمان PIN، يرجى إعادة إدخال الرمز',
        });
      }
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  };
}

// ─── Multi-Tenant Isolation Helper ────────────────────────────────────────────
// Guaranteed multi-tenant isolation: An authenticated user NEVER sees another shop's data!
export function getActiveShopId(req) {
  return req.user?.shop_id || null;
}
