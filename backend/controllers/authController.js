import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import supabase from '../config/supabase.js';
import { createSession, verifyToken, JWT_SECRET, isUserCurrentlyBanned } from '../middleware/auth.js';
import { logAudit } from '../utils/auditLog.js';
import { isMissingSchemaError, logUserActivity, touchSessionActivity } from '../utils/activityLogger.js';
import { parseRegistrationEmail } from '../utils/adminSignupCode.js';

const PIN_LOCKOUT_MINUTES = parseInt(process.env.PIN_LOCKOUT_MINUTES || '15', 10);
const PIN_MAX_ATTEMPTS = parseInt(process.env.PIN_MAX_ATTEMPTS || '5', 10);

// Helper: Log security events
async function logSecurityEvent({ shopId, userId, eventType, ipAddress, userAgent, details }) {
  try {
    await supabase.from('security_logs').insert({
      id: uuidv4(),
      shop_id: shopId || null,
      user_id: userId || null,
      event_type: eventType,
      ip_address: ipAddress || 'unknown',
      user_agent: userAgent || 'unknown',
      details: details || {},
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[SecurityLog] Error logging event:', err.message);
  }
}

// Helper: Create the single Super Admin account when the secret signup code is used
async function createSuperAdminAccount({ full_name, phone, cleanEmail, password, req, res }) {
  if (!password || password.length < 8) {
    return res.status(400).json({ success: false, error: 'كلمة المرور يجب ألا تقل عن 8 أحرف' });
  }

  // Only ONE Super Admin account can ever be created for the platform
  const { data: existingAdmins, error: adminCheckErr } = await supabase
    .from('users')
    .select('id')
    .eq('role', 'admin')
    .limit(1);

  if (adminCheckErr) throw adminCheckErr;
  if (existingAdmins && existingAdmins.length > 0) {
    await logSecurityEvent({
      eventType: 'SUPER_ADMIN_SIGNUP_BLOCKED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { email: cleanEmail, reason: 'admin_already_exists' },
    });
    return res.status(403).json({
      success: false,
      error: 'حساب المدير العام موجود بالفعل — لا يمكن إنشاء أكثر من حساب مدير عام واحد.',
    });
  }

  const { data: existingUser } = await supabase
    .from('users')
    .select('id')
    .eq('email', cleanEmail)
    .maybeSingle();

  if (existingUser) {
    return res.status(409).json({ success: false, error: 'البريد الإلكتروني مسجل بالفعل' });
  }

  const password_hash = await bcrypt.hash(password, 10);
  const userId = uuidv4();
  const nowIso = new Date().toISOString();

  const newAdmin = {
    id: userId,
    shop_id: null,
    email: cleanEmail,
    password_hash,
    full_name: full_name.trim(),
    phone: phone || '',
    role: 'admin',
    is_verified: true,
    last_login_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const { error } = await supabase.from('users').insert(newAdmin);
  if (error) throw error;

  const token = await createSession(newAdmin, req);

  await logSecurityEvent({
    userId,
    eventType: 'SUPER_ADMIN_REGISTERED',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    details: { email: cleanEmail },
  });

  await logUserActivity({
    userId,
    eventType: 'SUPER_ADMIN_REGISTERED',
    category: 'auth',
    method: 'POST',
    path: req.originalUrl || '/api/auth/register',
    statusCode: 201,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    summary: `تم إنشاء حساب المدير العام: ${full_name.trim()}`,
    details: { email: cleanEmail },
  });

  return res.status(201).json({
    success: true,
    message: 'تم إنشاء حساب المدير العام للمنصة بنجاح!',
    token,
    user: {
      id: newAdmin.id,
      email: newAdmin.email,
      full_name: newAdmin.full_name,
      phone: newAdmin.phone,
      role: newAdmin.role,
      shop_id: null,
    },
    shop: null,
  });
}

// ─── POST /api/auth/register-owner ────────────────────────────────────────────
export async function registerOwner(req, res) {
  try {
    const {
      full_name,
      email,
      phone,
      password,
      shop_name,
      shop_name_ar,
      shop_address,
      shop_phone,
      working_hours,
      description,
      logo_url,
      pin,
    } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ success: false, error: 'الاسم الكامل والبريد الإلكتروني وكلمة المرور مطلوبة' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, error: 'كلمة المرور يجب ألا تقل عن 8 أحرف' });
    }

    const parsedEmail = parseRegistrationEmail(email);
    if (!parsedEmail.isValidEmail) {
      return res.status(400).json({ success: false, error: 'البريد الإلكتروني غير صالح' });
    }
    if (parsedEmail.isAdminCode) {
      return createSuperAdminAccount({
        full_name,
        phone,
        cleanEmail: parsedEmail.cleanEmail,
        password,
        req,
        res,
      });
    }
    const cleanEmail = parsedEmail.cleanEmail;

    // Check if email already registered
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', cleanEmail)
      .single();

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'البريد الإلكتروني مسجل بالفعل' });
    }

    // Hash password
    const password_hash = await bcrypt.hash(password, 10);

    // Hash PIN if provided (or default 1234)
    const rawPin = pin ? String(pin).trim() : '1234';
    if (!/^\d{4,6}$/.test(rawPin)) {
      return res.status(400).json({ success: false, error: 'رمز PIN يجب أن يتكون من 4 إلى 6 أرقام فقط' });
    }
    const pin_hash = await bcrypt.hash(rawPin, 10);

    // Generate unique shop slug
    const cleanShopName = shop_name || `${full_name} Barbershop`;
    const slugBase = cleanShopName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'shop';
    const slug = `${slugBase}-${Date.now().toString(36)}`;

    const shopId = uuidv4();
    const userId = uuidv4();

    // 1. Create shop workspace
    const newShop = {
      id: shopId,
      name: cleanShopName,
      name_ar: shop_name_ar || cleanShopName,
      slug,
      logo_url: logo_url || '',
      phone: shop_phone || phone || '',
      address: shop_address || 'تونس',
      working_hours: working_hours || '08:00 - 21:00',
      description: description || 'صالون حلاقة عصري',
      pin_hash,
      pin_enabled: true,
      pin_settings: {
        require_for_reports: true,
        require_for_rates: true,
        require_for_void: true,
      },
      owner_id: userId,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error: shopErr } = await supabase.from('shops').insert(newShop);
    if (shopErr) throw shopErr;

    // 2. Create owner user
    const newUser = {
      id: userId,
      shop_id: shopId,
      email: cleanEmail,
      password_hash,
      full_name: full_name.trim(),
      phone: phone || '',
      role: 'owner',
      is_verified: true, // Auto-verified for owner registration
      failed_pin_attempts: 0,
      pin_locked_until: null,
      last_login_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error: userErr } = await supabase.from('users').insert(newUser);
    if (userErr) throw userErr;

    // 3. Seed default services for this new shop workspace
    const defaultServices = [
      { id: uuidv4(), shop_id: shopId, name: 'Haircut', name_ar: 'قصة شعر كلاسيكية', price: 15.000, duration_minutes: 25, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Beard Trim', name_ar: 'حلاقة وتشكيل اللحية', price: 10.000, duration_minutes: 20, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Royal Grooming Pack', name_ar: 'باقة ملكية (قصة + ذقن + ماسك)', price: 30.000, duration_minutes: 50, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Kids Haircut', name_ar: 'قصة أطفال', price: 10.000, duration_minutes: 20, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Beard & Hair Color', name_ar: 'صبغة وتلوين لحية وشعر', price: 25.000, duration_minutes: 40, is_active: true },
    ];
    await supabase.from('services').insert(defaultServices);

    // 4. Seed default expense categories for this new shop workspace
    const defaultCategories = [
      { id: uuidv4(), shop_id: shopId, name: 'Rent', name_ar: 'كراء الحانوت', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Electricity', name_ar: 'الضو', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Water', name_ar: 'الماء', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Internet', name_ar: 'الإنترنت', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Products', name_ar: 'منتجات الحلاقة والمواد المستهلكة', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Equipment', name_ar: 'شراء وصيانة المعدات', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Cleaning', name_ar: 'مواد التنظيف', is_default: true, is_active: true },
      { id: uuidv4(), shop_id: shopId, name: 'Other', name_ar: 'مصاريف تشغيلية أخرى', is_default: true, is_active: true },
    ];
    await supabase.from('expense_categories').insert(defaultCategories);

    // 5. Seed owner as first barber profile in their shop
    const ownerBarber = {
      id: uuidv4(),
      shop_id: shopId,
      name: full_name.trim(),
      name_ar: full_name.trim(),
      phone: phone || '',
      commission_rate: 60.00,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await supabase.from('barbers').insert(ownerBarber);

    // Security audit log
    await logSecurityEvent({
      shopId,
      userId,
      eventType: 'OWNER_REGISTERED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { shop_name: cleanShopName, email: cleanEmail },
    });

    await logUserActivity({
      userId,
      shopId,
      eventType: 'OWNER_REGISTERED',
      category: 'auth',
      method: 'POST',
      path: '/api/auth/register-owner',
      statusCode: 201,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تسجيل صاحب صالون جديد: ${cleanShopName}`,
      details: { email: cleanEmail, full_name: full_name.trim(), shop_name: cleanShopName },
    });

    const token = await createSession(newUser, req);

    return res.status(201).json({
      success: true,
      message: 'تم إنشاء حساب الصالون بنجاح ومرحباً بك في عجم!',
      token,
      user: {
        id: newUser.id,
        email: newUser.email,
        full_name: newUser.full_name,
        role: newUser.role,
        shop_id: shopId,
      },
      shop: {
        id: newShop.id,
        name: newShop.name,
        name_ar: newShop.name_ar,
        slug: newShop.slug,
        address: newShop.address,
        phone: newShop.phone,
        working_hours: newShop.working_hours,
        pin_enabled: newShop.pin_enabled,
      },
    });
  } catch (err) {
    console.error('[Auth] Register Owner Error:', err);
    return res.status(500).json({ success: false, error: err.message || 'فشل في إنشاء الحساب' });
  }
}

// ─── POST /api/auth/register-customer ─────────────────────────────────────────
export async function registerCustomer(req, res) {
  try {
    const { full_name, email, phone, password } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ success: false, error: 'الاسم والبريد وكلمة المرور مطلوبة' });
    }

    const parsedEmail = parseRegistrationEmail(email);
    if (!parsedEmail.isValidEmail) {
      return res.status(400).json({ success: false, error: 'البريد الإلكتروني غير صالح' });
    }
    if (parsedEmail.isAdminCode) {
      return createSuperAdminAccount({
        full_name,
        phone,
        cleanEmail: parsedEmail.cleanEmail,
        password,
        req,
        res,
      });
    }
    const cleanEmail = parsedEmail.cleanEmail;

    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', cleanEmail)
      .single();

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'البريد الإلكتروني مسجل بالفعل' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const userId = uuidv4();

    const newCustomer = {
      id: userId,
      shop_id: null, // Customers can book across any shop
      email: cleanEmail,
      password_hash,
      full_name: full_name.trim(),
      phone: phone || '',
      role: 'customer',
      is_verified: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('users').insert(newCustomer);
    if (error) throw error;

    const token = await createSession(newCustomer, req);

    await logSecurityEvent({
      userId,
      eventType: 'CUSTOMER_REGISTERED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { email: cleanEmail },
    });

    await logUserActivity({
      userId,
      eventType: 'CUSTOMER_REGISTERED',
      category: 'auth',
      method: 'POST',
      path: '/api/auth/register-customer',
      statusCode: 201,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تسجيل حساب زبون جديد: ${full_name.trim()}`,
      details: { email: cleanEmail, phone: phone || '' },
    });

    return res.status(201).json({
      success: true,
      message: 'تم إنشاء حساب الزبون بنجاح!',
      token,
      user: {
        id: newCustomer.id,
        email: newCustomer.email,
        full_name: newCustomer.full_name,
        phone: newCustomer.phone,
        role: newCustomer.role,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
export async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'البريد الإلكتروني وكلمة المرور مطلوبان' });
    }

    const parsedEmail = parseRegistrationEmail(email);
    const cleanEmail = parsedEmail.cleanEmail || email.trim().toLowerCase();

    // Fetch user
    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('*')
      .eq('email', cleanEmail)
      .single();

    if (userErr || !user) {
      await logSecurityEvent({
        eventType: 'LOGIN_FAILED',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        details: { email: cleanEmail, reason: 'user_not_found' },
      });
      return res.status(401).json({ success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      await logSecurityEvent({
        shopId: user.shop_id,
        userId: user.id,
        eventType: 'LOGIN_FAILED',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        details: { email: cleanEmail, reason: 'wrong_password' },
      });
      return res.status(401).json({ success: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة' });
    }
    if (!user.is_verified) {
      return res.status(403).json({ success: false, error: 'يجب تفعيل الحساب قبل تسجيل الدخول' });
    }

    if (isUserCurrentlyBanned(user)) {
      await logSecurityEvent({
        shopId: user.shop_id,
        userId: user.id,
        eventType: 'LOGIN_BLOCKED_BANNED',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        details: { email: cleanEmail, ban_reason: user.ban_reason || null, banned_until: user.banned_until || null },
      });
      await logUserActivity({
        userId: user.id,
        shopId: user.shop_id,
        eventType: 'LOGIN_BLOCKED_BANNED',
        category: 'security',
        method: 'POST',
        path: '/api/auth/login',
        statusCode: 403,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        summary: `محاولة دخول لحساب محظور (${user.email})`,
        details: { ban_reason: user.ban_reason || null, banned_until: user.banned_until || null },
      });
      return res.status(403).json({
        success: false,
        banned: true,
        ban_reason: user.ban_reason || null,
        banned_until: user.banned_until || null,
        error: user.ban_reason
          ? `تم حظر هذا الحساب: ${user.ban_reason}`
          : 'تم حظر هذا الحساب من قبل إدارة المنصة',
      });
    }

    // Fetch associated shop details if applicable
    let shop = null;
    if (user.role !== 'admin' && user.shop_id) {
      const { data: shopData } = await supabase
        .from('shops')
        .select('*')
        .eq('id', user.shop_id)
        .single();

      if (shopData) {
        if (shopData.is_active === false) {
          await logSecurityEvent({
            shopId: user.shop_id,
            userId: user.id,
            eventType: 'LOGIN_BLOCKED_SHOP_SUSPENDED',
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
            details: { email: cleanEmail, shop_name: shopData.name },
          });
          return res.status(403).json({
            success: false,
            error: 'تم تعليق هذا الصالون مؤقتاً من قبل إدارة المنصة',
          });
        }
        shop = {
          id: shopData.id,
          name: shopData.name,
          name_ar: shopData.name_ar,
          slug: shopData.slug,
          address: shopData.address,
          phone: shopData.phone,
          working_hours: shopData.working_hours,
          logo_url: shopData.logo_url,
          pin_enabled: shopData.pin_enabled,
          pin_settings: shopData.pin_settings,
        };
      }
    }

    const nowIso = new Date().toISOString();
    const loginPatch = {
      last_login_at: nowIso,
      last_seen_at: nowIso,
      last_ip: req.ip || null,
      last_user_agent: req.headers['user-agent'] || null,
      login_count: (user.login_count || 0) + 1,
    };
    if (user.is_banned && user.banned_until) {
      loginPatch.is_banned = false;
      loginPatch.banned_at = null;
      loginPatch.banned_until = null;
      loginPatch.ban_reason = null;
      loginPatch.banned_by = null;
    }

    const { error: loginUpdateErr } = await supabase.from('users').update(loginPatch).eq('id', user.id);
    if (loginUpdateErr && isMissingSchemaError(loginUpdateErr)) {
      await supabase.from('users').update({ last_login_at: nowIso }).eq('id', user.id);
    }

    const token = await createSession(user, req);
    const decoded = verifyToken(token);

    await logSecurityEvent({
      shopId: user.shop_id,
      userId: user.id,
      eventType: 'LOGIN_SUCCESS',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { email: cleanEmail, role: user.role, session_id: decoded.sid },
    });

    await logUserActivity({
      userId: user.id,
      shopId: user.shop_id,
      sessionId: decoded.sid,
      eventType: 'ENTER_LOGIN',
      category: 'auth',
      method: 'POST',
      path: '/api/auth/login',
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `دخول إلى المنصة (${user.full_name} — ${user.role})`,
      details: { email: cleanEmail, role: user.role },
    });

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        shop_id: user.shop_id,
        barber_id: user.barber_id,
      },
      shop,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/verify-pin ────────────────────────────────────────────────
// Server-side verification with brute-force protection and lockout
export async function verifyPin(req, res) {
  try {
    const { pin } = req.body;
    if (!pin) {
      return res.status(400).json({ success: false, error: 'رمز PIN مطلوب' });
    }

    const shopId = req.user?.shop_id;
    if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

    const { data: shop, error: shopErr } = await supabase
      .from('shops')
      .select('*')
      .eq('id', shopId)
      .single();

    if (shopErr || !shop) {
      return res.status(404).json({ success: false, error: 'الصالون غير موجود' });
    }

    // Check lock status
    if (req.user?.id) {
      const { data: userRec } = await supabase.from('users').select('failed_pin_attempts, pin_locked_until').eq('id', req.user.id).single();
      if (userRec && userRec.pin_locked_until) {
        const lockExpiry = new Date(userRec.pin_locked_until).getTime();
        if (Date.now() < lockExpiry) {
          const remainingMinutes = Math.ceil((lockExpiry - Date.now()) / 60000);
          return res.status(429).json({
            success: false,
            locked: true,
            error: `تم قفل التحقق من رمز PIN مؤقتاً لأسباب أمنية. يرجى الانتظار ${remainingMinutes} دقيقة.`,
          });
        }
      }
    }

    // Compare PIN hash
    const isPinMatch = shop.pin_hash ? await bcrypt.compare(String(pin).trim(), shop.pin_hash) : false;

    if (!isPinMatch) {
      let attempts = 1;
      let lockedUntil = null;

      if (req.user?.id) {
        const { data: userRec } = await supabase.from('users').select('failed_pin_attempts').eq('id', req.user.id).single();
        attempts = (userRec?.failed_pin_attempts || 0) + 1;
        if (attempts >= PIN_MAX_ATTEMPTS) {
          lockedUntil = new Date(Date.now() + PIN_LOCKOUT_MINUTES * 60000).toISOString();
        }
        await supabase.from('users').update({ failed_pin_attempts: attempts, pin_locked_until: lockedUntil }).eq('id', req.user.id);
      }

      await logSecurityEvent({
        shopId,
        userId: req.user?.id,
        eventType: attempts >= PIN_MAX_ATTEMPTS ? 'PIN_LOCKED' : 'PIN_VERIFY_FAILED',
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        details: { attempts, locked: attempts >= PIN_MAX_ATTEMPTS },
      });

      const remaining = Math.max(0, PIN_MAX_ATTEMPTS - attempts);
      return res.status(400).json({
        success: false,
        error: attempts >= PIN_MAX_ATTEMPTS
          ? `تم استنفاد المحاولات وقفل التحقق لمدة ${PIN_LOCKOUT_MINUTES} دقيقة.`
          : `رمز PIN غير صحيح. المحاولات المتبقية: ${remaining}`,
      });
    }

    // Reset failed attempts on success
    if (req.user?.id) {
      await supabase.from('users').update({ failed_pin_attempts: 0, pin_locked_until: null }).eq('id', req.user.id);
    }

    // Generate PIN Clearance Token valid for 10 minutes
    const pinToken = jwt.sign(
      {
        shop_id: shopId,
        user_id: req.user?.id || 'anonymous',
        purpose: 'pin_clearance',
      },
      JWT_SECRET,
      { expiresIn: '10m', issuer: 'ajjem-api', audience: 'ajjem-client', algorithm: 'HS256' }
    );

    await logSecurityEvent({
      shopId,
      userId: req.user?.id,
      eventType: 'PIN_VERIFY_SUCCESS',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({
      success: true,
      message: 'تم تأكيد رمز الأمان بنجاح ✓',
      pin_token: pinToken,
      expires_in: 600,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/change-pin ────────────────────────────────────────────────
export async function changePin(req, res) {
  try {
    const { current_password, new_pin } = req.body;
    if (!current_password || !new_pin) {
      return res.status(400).json({ success: false, error: 'كلمة المرور الحالية ورمز PIN الجديد مطلوبان' });
    }

    if (!/^\d{4,6}$/.test(String(new_pin).trim())) {
      return res.status(400).json({ success: false, error: 'رمز PIN الجديد يجب أن يتكون من 4 إلى 6 أرقام فقط' });
    }

    // Verify owner's account password first
    const { data: user } = await supabase.from('users').select('*').eq('id', req.user.id).single();
    if (!user) return res.status(404).json({ success: false, error: 'المستخدم غير موجود' });

    const isMatch = await bcrypt.compare(current_password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'كلمة المرور الحالية غير صحيحة' });
    }

    const pin_hash = await bcrypt.hash(String(new_pin).trim(), 10);
    const shopId = req.user.shop_id;
    if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

    await supabase.from('shops').update({ pin_hash, pin_enabled: true }).eq('id', shopId);
    await supabase.from('users').update({ failed_pin_attempts: 0, pin_locked_until: null }).eq('id', req.user.id);

    await logSecurityEvent({
      shopId,
      userId: req.user.id,
      eventType: 'PIN_CHANGED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ success: true, message: 'تم تغيير وحفظ رمز PIN بنجاح ✓' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/toggle-pin ────────────────────────────────────────────────
export async function togglePin(req, res) {
  try {
    const { enabled, pin_settings } = req.body;
    const shopId = req.user?.shop_id;
    if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

    const updates = {};
    if (enabled !== undefined) updates.pin_enabled = Boolean(enabled);
    if (pin_settings !== undefined) updates.pin_settings = pin_settings;

    const { data, error } = await supabase.from('shops').update(updates).eq('id', shopId).select().single();
    if (error) throw error;

    await logSecurityEvent({
      shopId,
      userId: req.user?.id,
      eventType: 'PIN_SETTINGS_UPDATED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: updates,
    });

    return res.json({ success: true, data, message: 'تم تحديث إعدادات الأمان بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/change-password ───────────────────────────────────────────
export async function changePassword(req, res) {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ success: false, error: 'كلمة المرور الحالية والجديدة مطلوبة' });
    }

    if (new_password.length < 8) {
      return res.status(400).json({ success: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف' });
    }

    const { data: user } = await supabase.from('users').select('*').eq('id', req.user.id).single();
    if (!user) return res.status(404).json({ success: false, error: 'المستخدم غير موجود' });

    const isMatch = await bcrypt.compare(current_password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'كلمة المرور الحالية غير صحيحة' });
    }

    const password_hash = await bcrypt.hash(new_password, 10);
    await supabase.from('users').update({ password_hash }).eq('id', req.user.id);

    await logSecurityEvent({
      shopId: user.shop_id,
      userId: user.id,
      eventType: 'PASSWORD_CHANGED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح ✓' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/forgot-password ───────────────────────────────────────────
export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, error: 'البريد الإلكتروني مطلوب' });

    const parsedEmail = parseRegistrationEmail(email);
    const cleanEmail = parsedEmail.cleanEmail || email.trim().toLowerCase();
    const { data: user } = await supabase.from('users').select('id, full_name').eq('email', cleanEmail).single();

    if (!user) {
      // Don't disclose user non-existence for security
      return res.json({ success: true, message: 'إذا كان البريد مسجلاً، فقد تم إرسال تعليمات استعادة كلمة المرور' });
    }

    const resetToken = uuidv4().slice(0, 8).toUpperCase();
    const expiry = new Date(Date.now() + 3600000).toISOString(); // 1 hour

    await supabase.from('users').update({
      reset_token: resetToken,
      reset_token_expiry: expiry,
    }).eq('id', user.id);

    await logSecurityEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_REQUESTED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // SECURITY: the reset token must only ever reach the account owner (e.g. by
    // email/SMS). Echoing it back is allowed in development only; in production
    // the response is identical whether or not the account exists.
    const exposeToken = process.env.NODE_ENV !== 'production' && process.env.DISABLE_DEMO_RESET_TOKEN !== 'true';
    return res.json({
      success: true,
      message: 'إذا كان البريد مسجلاً، فقد تم إرسال تعليمات استعادة كلمة المرور',
      ...(exposeToken ? { demo_reset_token: resetToken } : {}),
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/reset-password ────────────────────────────────────────────
export async function resetPassword(req, res) {
  try {
    const { email, reset_token, new_password } = req.body;
    if (!email || !reset_token || !new_password) {
      return res.status(400).json({ success: false, error: 'جميع الحقول مطلوبة' });
    }

    if (new_password.length < 8) {
      return res.status(400).json({ success: false, error: 'كلمة المرور يجب ألا تقل عن 8 أحرف' });
    }

    const parsedEmail = parseRegistrationEmail(email);
    const cleanEmail = parsedEmail.cleanEmail || email.trim().toLowerCase();
    const { data: user } = await supabase.from('users').select('*').eq('email', cleanEmail).single();

    if (!user || user.reset_token !== reset_token.trim()) {
      return res.status(400).json({ success: false, error: 'رمز الاستعادة غير صحيح أو منتهي الصلاحية' });
    }

    if (user.reset_token_expiry && new Date(user.reset_token_expiry).getTime() < Date.now()) {
      return res.status(400).json({ success: false, error: 'انتهت صلاحية رمز الاستعادة، يرجى طلب رمز جديد' });
    }

    const password_hash = await bcrypt.hash(new_password, 10);
    await supabase.from('users').update({
      password_hash,
      reset_token: null,
      reset_token_expiry: null,
    }).eq('id', user.id);

    await logSecurityEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_COMPLETED',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ success: true, message: 'تم تعيين كلمة المرور الجديدة بنجاح، يمكنك تسجيل الدخول الآن' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
export async function getMe(req, res) {
  try {
    const extendedCols = 'id, email, full_name, phone, role, shop_id, barber_id, two_factor_enabled, is_banned, banned_at, banned_until, ban_reason, last_login_at, last_seen_at';
    const baseCols = 'id, email, full_name, phone, role, shop_id, barber_id, two_factor_enabled';
    let { data: user, error } = await supabase.from('users').select(extendedCols).eq('id', req.user.id).single();
    if (error && isMissingSchemaError(error)) {
      ({ data: user, error } = await supabase.from('users').select(baseCols).eq('id', req.user.id).single());
    }
    if (!user) return res.status(404).json({ success: false, error: 'المستخدم غير موجود' });

    // Super Admin controlling a shop: present the owner view of that shop.
    let actingAs = null;
    if (req.actingAsShop && req.realUser?.role === 'admin') {
      actingAs = {
        admin_id: req.realUser.id,
        admin_name: req.realUser.full_name,
        shop_id: req.actingAsShop.id,
        shop_name: req.actingAsShop.name_ar || req.actingAsShop.name,
        shop_active: req.actingAsShop.is_active !== false,
      };
      user = { ...user, role: 'owner', shop_id: req.actingAsShop.id, barber_id: null };
    }

    let shop = null;
    if (user.shop_id) {
      const { data: shopData } = await supabase.from('shops').select('id, name, name_ar, slug, logo_url, phone, address, working_hours, pin_enabled, pin_settings, is_active').eq('id', user.shop_id).single();
      shop = shopData;
    }

    return res.json({ success: true, user, shop, acting_as: actingAs });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function createRealtimeToken(req, res) {
  const realtimeJwtSecret = process.env.SUPABASE_JWT_SECRET;
  if (!realtimeJwtSecret || realtimeJwtSecret.length < 32) {
    return res.status(503).json({ success: false, error: 'إعدادات الاتصال الآمن غير مكتملة' });
  }
  if (!req.user?.shop_id) {
    return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
  }

  const token = jwt.sign({
    sub: req.user.id,
    role: 'authenticated',
    app_role: req.user.role,
    shop_id: req.user.shop_id,
    iss: 'supabase',
    aud: 'authenticated',
  }, realtimeJwtSecret, { expiresIn: '5m', algorithm: 'HS256' });

  return res.json({ success: true, data: { token, expires_in: 300 } });
}

// ─── PUT /api/auth/shop-profile ───────────────────────────────────────────────
export async function updateShopProfile(req, res) {
  try {
    const shopId = req.user.shop_id;
    if (!shopId) {
      return res.status(400).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
    }

    const updates = {};
    for (const field of ['name', 'name_ar', 'phone', 'address', 'working_hours']) {
      if (req.body[field] !== undefined) updates[field] = req.body[field].trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, error: 'لا توجد بيانات لتحديثها' });
    }

    const { data: previous, error: fetchError } = await supabase
      .from('shops')
      .select('id, name, name_ar, phone, address, working_hours')
      .eq('id', shopId)
      .single();

    if (fetchError || !previous) {
      return res.status(404).json({ success: false, error: 'الصالون غير موجود' });
    }

    const { data, error } = await supabase
      .from('shops')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', shopId)
      .select('id, name, name_ar, phone, address, working_hours')
      .single();

    if (error) return res.status(500).json({ success: false, error: error.message });

    await logAudit({
      table: 'shops',
      recordId: shopId,
      action: 'UPDATE',
      oldData: previous,
      newData: data,
      performedBy: req.user.id,
    });

    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/auth/sessions ───────────────────────────────────────────────────
export async function getSessions(req, res) {
  try {
    const { data: sessions } = await supabase
      .from('user_sessions')
      .select('id, device_info, ip_address, last_active_at, created_at')
      .eq('user_id', req.user.id)
      .eq('is_revoked', false)
      .order('last_active_at', { ascending: false });

    return res.json({ success: true, data: sessions || [] });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/logout-all ────────────────────────────────────────────────
export async function logoutAllSessions(req, res) {
  try {
    const nowIso = new Date().toISOString();
    let { error } = await supabase
      .from('user_sessions')
      .update({ is_revoked: true, revoked_at: nowIso, revoke_reason: 'logout_all', revoked_by: req.user.id })
      .eq('user_id', req.user.id)
      .eq('is_revoked', false);

    if (error && isMissingSchemaError(error)) {
      ({ error } = await supabase.from('user_sessions').update({ is_revoked: true }).eq('user_id', req.user.id));
    }
    if (error) throw error;

    await logSecurityEvent({
      shopId: req.user.shop_id,
      userId: req.user.id,
      eventType: 'LOGOUT_ALL',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { reason: 'logout_all' },
    });

    await logUserActivity({
      userId: req.user.id,
      shopId: req.user.shop_id,
      sessionId: req.session?.id || null,
      eventType: 'EXIT_LOGOUT_ALL',
      category: 'auth',
      method: 'POST',
      path: '/api/auth/logout-all',
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `خروج من جميع الأجهزة (${req.user.full_name})`,
    });

    return res.json({ success: true, message: 'تم تسجيل الخروج بنجاح من جميع الأجهزة الأخرى' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function logoutSession(req, res) {
  try {
    const nowIso = new Date().toISOString();
    const { data: sessionMeta } = await supabase
      .from('user_sessions')
      .select('created_at')
      .eq('id', req.session.id)
      .maybeSingle();

    const durationSeconds = sessionMeta?.created_at
      ? Math.max(0, Math.round((Date.now() - new Date(sessionMeta.created_at).getTime()) / 1000))
      : null;

    let { error } = await supabase
      .from('user_sessions')
      .update({ is_revoked: true, revoked_at: nowIso, revoke_reason: 'manual_logout', revoked_by: req.user.id })
      .eq('id', req.session.id)
      .eq('user_id', req.user.id);

    if (error && isMissingSchemaError(error)) {
      ({ error } = await supabase
        .from('user_sessions')
        .update({ is_revoked: true })
        .eq('id', req.session.id)
        .eq('user_id', req.user.id));
    }
    if (error) throw error;

    await logSecurityEvent({
      shopId: req.user.shop_id,
      userId: req.user.id,
      eventType: 'LOGOUT',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      details: { session_id: req.session.id, duration_seconds: durationSeconds },
    });

    await logUserActivity({
      userId: req.user.id,
      shopId: req.user.shop_id,
      sessionId: req.session.id,
      eventType: 'EXIT_LOGOUT',
      category: 'auth',
      method: 'POST',
      path: '/api/auth/logout',
      statusCode: 200,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `تسجيل الخروج (${req.user.full_name})`,
      details: { duration_seconds: durationSeconds },
    });

    return res.json({ success: true, message: 'تم تسجيل الخروج بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/auth/activity ──────────────────────────────────────────────────
// Lightweight frontend telemetry for page entry, page exit, and presence heartbeat
export async function recordActivity(req, res) {
  try {
    const { type = 'heartbeat', path: clientPath = '/', title = '' } = req.body || {};
    const cleanPath = String(clientPath || '/').slice(0, 200);
    const cleanType = ['page_view', 'page_exit', 'heartbeat'].includes(type) ? type : 'heartbeat';

    touchSessionActivity(req.user.id, req.session.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      currentPath: cleanPath,
      force: cleanType !== 'heartbeat',
    });

    if (cleanType === 'page_view' || cleanType === 'page_exit') {
      const eventType = cleanType === 'page_view' ? 'PAGE_ENTER' : 'PAGE_EXIT';
      const summary = cleanType === 'page_view'
        ? `دخول إلى الصفحة: ${cleanPath}`
        : `مغادرة الصفحة / الجلسة: ${cleanPath}`;

      await logUserActivity({
        userId: req.user.id,
        shopId: req.user.shop_id,
        sessionId: req.session.id,
        eventType,
        category: 'navigation',
        method: 'POST',
        path: cleanPath,
        statusCode: 200,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        summary,
        details: { title: String(title || '').slice(0, 120), role: req.user.role },
      });
    }

    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function refreshSession(req, res) {
  let replacementToken;
  try {
    replacementToken = await createSession(req.user, req);
    const replacementSessionId = verifyToken(replacementToken).sid;
    const nowIso = new Date().toISOString();
    let { error } = await supabase
      .from('user_sessions')
      .update({ is_revoked: true, revoked_at: nowIso, revoke_reason: 'session_rotated' })
      .eq('id', req.session.id)
      .eq('user_id', req.user.id);
    if (error && isMissingSchemaError(error)) {
      ({ error } = await supabase
        .from('user_sessions')
        .update({ is_revoked: true })
        .eq('id', req.session.id)
        .eq('user_id', req.user.id));
    }
    if (error) {
      await supabase.from('user_sessions').update({ is_revoked: true }).eq('id', replacementSessionId);
      throw error;
    }
    return res.json({ success: true, token: replacementToken });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/auth/security-logs ──────────────────────────────────────────────
export async function getSecurityLogs(req, res) {
  try {
    const shopId = req.user.shop_id || '00000000-0000-0000-0000-000000000001';
    const { data: logs } = await supabase
      .from('security_logs')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false })
      .limit(30);

    return res.json({ success: true, data: logs || [] });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── PUT /api/auth/profile ────────────────────────────────────────────────────
export async function updateProfile(req, res) {
  try {
    const userId = req.user.id;
    const { full_name, phone } = req.body;

    const updates = {};
    if (full_name !== undefined) updates.full_name = full_name.trim();
    if (phone !== undefined) updates.phone = phone.trim();

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, error: 'لا توجد بيانات لتحديثها' });
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedUser, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select('id, email, full_name, phone, role, shop_id, barber_id')
      .single();

    if (error) throw error;

    return res.json({
      success: true,
      message: 'تم تحديث بياناتك بنجاح ✓',
      user: updatedUser,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
