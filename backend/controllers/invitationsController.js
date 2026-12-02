import { appLink } from '../utils/publicUrl.js';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import supabase from '../config/supabase.js';
import { createSession, getActiveShopId } from '../middleware/auth.js';
import { logUserActivity } from '../utils/activityLogger.js';

// ─── POST /api/invitations ───────────────────────────────────────────────────
// Owner creates a single-use barber invitation
export async function createInvitation(req, res) {
  try {
    const { barber_name, email, phone, commission_rate } = req.body;
    if (!barber_name) {
      return res.status(400).json({ success: false, error: 'اسم الحلاق مطلوب' });
    }

    const shopId = getActiveShopId(req);
    if (!shopId) {
      return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString(); // 7 days

    const rate = commission_rate !== undefined && commission_rate !== null && commission_rate !== ''
      ? Number(commission_rate)
      : 50;

    const newInvite = {
      id: uuidv4(),
      shop_id: shopId,
      token,
      barber_name: barber_name.trim(),
      email: email ? email.trim().toLowerCase() : null,
      phone: phone || null,
      commission_rate: rate,
      status: 'pending',
      expires_at: expiresAt,
      created_by: req.user?.id || null,
      created_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('barber_invitations').insert(newInvite);
    if (error) throw error;

    const inviteUrl = appLink(req, `/invite/${token}`);

    return res.status(201).json({
      success: true,
      data: {
        ...newInvite,
        invite_url: inviteUrl,
      },
      message: 'تم إنشاء رابط الدعوة بنجاح ✓',
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/invitations/verify/:token ───────────────────────────────────────
// Public endpoint for barber opening the invite link
export async function getInvitationByToken(req, res) {
  try {
    const { token } = req.params;

    const { data: invite, error } = await supabase
      .from('barber_invitations')
      .select('*, shops(id, name, name_ar, logo_url, address, phone)')
      .eq('token', token)
      .single();

    if (error || !invite) {
      return res.status(404).json({ success: false, error: 'رابط الدعوة غير صالح أو غير موجود' });
    }

    if (invite.status !== 'pending') {
      return res.status(400).json({
        success: false,
        error: invite.status === 'accepted' ? 'تم استخدام رابط الدعوة هذا من قبل' : 'تم إلغاء رابط الدعوة',
      });
    }

    if (new Date(invite.expires_at).getTime() < Date.now()) {
      await supabase.from('barber_invitations').update({ status: 'expired' }).eq('id', invite.id);
      return res.status(400).json({ success: false, error: 'انتهت صلاحية رابط الدعوة، يرجى طلب دعوة جديدة من صاحب الصالون' });
    }

    return res.json({
      success: true,
      data: {
        id: invite.id,
        barber_name: invite.barber_name,
        email: invite.email,
        phone: invite.phone,
        commission_rate: invite.commission_rate,
        expires_at: invite.expires_at,
        shop: invite.shops,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/invitations/accept/:token (also /api/invitations/:token/accept) ─
// Barber completes registration via invitation link
export async function acceptInvitation(req, res) {
  try {
    const { token } = req.params;
    const { email, password, phone } = req.body;

    if (!password || password.length < 8) {
      return res.status(400).json({ success: false, error: 'كلمة المرور مطلوبة ويجب ألا تقل عن 8 أحرف' });
    }

    // 1. Verify invitation
    const { data: invite } = await supabase
      .from('barber_invitations')
      .select('*')
      .eq('token', token)
      .single();

    if (!invite || invite.status !== 'pending') {
      return res.status(400).json({ success: false, error: 'رابط الدعوة غير صالح أو مستخدم مسبقاً' });
    }

    if (new Date(invite.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ success: false, error: 'انتهت صلاحية رابط الدعوة' });
    }

    const cleanEmail = (email || invite.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return res.status(400).json({ success: false, error: 'البريد الإلكتروني مطلوب لإتمام التسجيل' });
    }

    // Check if email already registered
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', cleanEmail)
      .single();

    if (existingUser) {
      return res.status(409).json({ success: false, error: 'البريد الإلكتروني مسجل بالفعل' });
    }

    // 2. Create barber entry in barbers table
    const barberId = uuidv4();
    const newBarber = {
      id: barberId,
      shop_id: invite.shop_id,
      name: invite.barber_name,
      name_ar: invite.barber_name,
      phone: phone || invite.phone || '',
      commission_rate: invite.commission_rate,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const { error: barberErr } = await supabase.from('barbers').insert(newBarber);
    if (barberErr) throw barberErr;

    // 3. Create user entry with BARBER role
    const password_hash = await bcrypt.hash(password, 10);
    const userId = uuidv4();

    const newUser = {
      id: userId,
      shop_id: invite.shop_id,
      email: cleanEmail,
      password_hash,
      full_name: invite.barber_name,
      phone: phone || invite.phone || '',
      role: 'barber',
      barber_id: barberId,
      is_verified: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const { error: userErr } = await supabase.from('users').insert(newUser);
    if (userErr) {
      await supabase.from('barbers').delete().eq('id', barberId);
      throw userErr;
    }

    // 4. Mark invitation as accepted
    await supabase
      .from('barber_invitations')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('id', invite.id);

    const authToken = await createSession(newUser, req);

    await logUserActivity({
      userId,
      shopId: invite.shop_id,
      eventType: 'BARBER_REGISTERED',
      category: 'auth',
      method: 'POST',
      path: `/api/invitations/accept/${token}`,
      statusCode: 201,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      summary: `انضمام حلاق جديد عبر الدعوة: ${invite.barber_name}`,
      details: { email: cleanEmail, barber_id: barberId },
    });

    const { data: shopData } = await supabase
      .from('shops')
      .select('id, name, name_ar, slug, logo_url, phone, address, working_hours, pin_enabled, pin_settings')
      .eq('id', invite.shop_id)
      .maybeSingle();

    return res.status(201).json({
      success: true,
      message: 'تم تفعيل حسابك كحلاق بنجاح ومرحباً بك في فريق الصالون!',
      token: authToken,
      user: {
        id: newUser.id,
        email: newUser.email,
        full_name: newUser.full_name,
        role: newUser.role,
        shop_id: newUser.shop_id,
        barber_id: barberId,
      },
      shop: shopData || null,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/invitations ─────────────────────────────────────────────────────
// Owner lists all shop invitations
export async function listInvitations(req, res) {
  try {
    const shopId = getActiveShopId(req);
    if (!shopId) {
      return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });
    }
    const { data: invites, error } = await supabase
      .from('barber_invitations')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const enriched = (invites || []).map((inv) => ({
      ...inv,
      invite_url: appLink(req, `/invite/${inv.token}`),
      is_expired: new Date(inv.expires_at).getTime() < Date.now(),
    }));

    return res.json({ success: true, data: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── DELETE /api/invitations/:id ──────────────────────────────────────────────
export async function revokeInvitation(req, res) {
  try {
    const { id } = req.params;
    const shopId = getActiveShopId(req);
    if (!shopId) return res.status(403).json({ success: false, error: 'لا يوجد صالون مرتبط بهذا الحساب' });

    const { data, error } = await supabase
      .from('barber_invitations')
      .update({ status: 'revoked' })
      .eq('id', id)
      .eq('shop_id', shopId)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ success: false, error: 'الدعوة غير موجودة' });

    return res.json({ success: true, message: 'تم إلغاء رابط الدعوة بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
