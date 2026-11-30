import { v4 as uuidv4 } from 'uuid';
import supabase from '../config/supabase.js';
import { getActiveShopId } from '../middleware/auth.js';

// ─── GET /api/appointments ───────────────────────────────────────────────────
export async function listAppointments(req, res) {
  try {
    const { date, status, barber_id, limit = 50, offset = 0 } = req.query;
    const shopId = getActiveShopId(req);

    let query = supabase
      .from('appointments')
      .select('*, barbers(id, name, name_ar), services(id, name, name_ar, price)', { count: 'exact' })
      .order('appointment_date', { ascending: false })
      .order('appointment_time', { ascending: true })
      .range(Number(offset), Number(offset) + Number(limit) - 1);

    // Customer appointments are tied to the authenticated account, never a caller-supplied phone.
    if (req.user?.role === 'customer') {
      query = query.eq('customer_id', req.user.id);
    } else {
      query = query.eq('shop_id', shopId);
      // If barber logged in, restrict to their assigned appointments
      if (req.user?.role === 'barber' && req.user.barber_id) {
        query = query.eq('barber_id', req.user.barber_id);
      }
    }

    if (date) query = query.eq('appointment_date', date);
    if (status) query = query.eq('status', status);
    if (barber_id) query = query.eq('barber_id', barber_id);

    const { data, error, count } = await query;
    if (error) throw error;

    return res.json({
      success: true,
      data: data || [],
      meta: { total: count, limit: Number(limit), offset: Number(offset) },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── POST /api/appointments ──────────────────────────────────────────────────
export async function createAppointment(req, res) {
  try {
    const {
      shop_id,
      barber_id,
      service_id,
      appointment_date,
      appointment_time,
      customer_name,
      customer_phone,
      notes,
    } = req.body;

    if (!appointment_date || !appointment_time || !customer_name || !customer_phone) {
      return res.status(400).json({ success: false, error: 'التاريخ، الوقت، اسم الزبون، ورقم الهاتف مطلوبة' });
    }

    const resolvedShopId = req.user?.shop_id || shop_id || '00000000-0000-0000-0000-000000000001';

    const { data: shop, error: shopError } = await supabase
      .from('shops')
      .select('id')
      .eq('id', resolvedShopId)
      .eq('is_active', true)
      .maybeSingle();
    if (shopError || !shop) {
      return res.status(404).json({ success: false, error: 'الصالون غير موجود أو غير نشط' });
    }

    if (barber_id) {
      const { data: barber } = await supabase
        .from('barbers')
        .select('id')
        .eq('id', barber_id)
        .eq('shop_id', resolvedShopId)
        .eq('is_active', true)
        .maybeSingle();
      if (!barber) return res.status(400).json({ success: false, error: 'الحلاق غير متاح في هذا الصالون' });
    }

    // Check barber conflict at that time
    if (barber_id) {
      const { data: conflict } = await supabase
        .from('appointments')
        .select('id')
        .eq('shop_id', resolvedShopId)
        .eq('barber_id', barber_id)
        .eq('appointment_date', appointment_date)
        .eq('appointment_time', appointment_time)
        .neq('status', 'cancelled')
        .maybeSingle();

      if (conflict) {
        return res.status(409).json({
          success: false,
          error: 'هذا الموعد محجوز مسبقاً لدى الحلاق المختار. يرجى اختيار وقت آخر.',
        });
      }
    }

    // Resolve service price
    let totalPrice = 15.000;
    if (service_id) {
      const { data: svc } = await supabase
        .from('services')
        .select('price')
        .eq('id', service_id)
        .eq('shop_id', resolvedShopId)
        .eq('is_active', true)
        .maybeSingle();
      if (!svc) return res.status(400).json({ success: false, error: 'الخدمة غير متاحة في هذا الصالون' });
      totalPrice = svc.price;
    }

    const newAppointment = {
      id: uuidv4(),
      shop_id: resolvedShopId,
      customer_id: req.user?.role === 'customer' ? req.user.id : null,
      customer_name: customer_name.trim(),
      customer_phone: customer_phone.trim(),
      barber_id: barber_id || null,
      service_id: service_id || null,
      appointment_date,
      appointment_time,
      status: 'confirmed',
      total_price: Number(totalPrice),
      notes: notes || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('appointments').insert(newAppointment).select('*, barbers(name, name_ar), services(name, name_ar)').single();
    if (error?.code === '23505') {
      return res.status(409).json({ success: false, error: 'هذا الموعد محجوز مسبقاً. يرجى اختيار وقت آخر.' });
    }
    if (error) throw error;

    return res.status(201).json({
      success: true,
      data,
      message: 'تم تأكيد موعدك بنجاح ونحن بانتظارك في الصالون! ✓',
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── PATCH /api/appointments/:id/status ──────────────────────────────────────
export async function updateAppointmentStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, error: 'حالة الموعد غير صالحة' });
    }

    // Role-based restrictions: customers can only cancel their own appointment
    if (req.user?.role === 'customer') {
      if (status !== 'cancelled') {
        return res.status(403).json({ success: false, error: 'يمكن للزبون فقط إلغاء موعده' });
      }

      const { data: existingApp } = await supabase
        .from('appointments')
        .select('id')
        .eq('id', id)
        .eq('customer_id', req.user.id)
        .maybeSingle();

      if (!existingApp) {
        return res.status(404).json({ success: false, error: 'الموعد غير موجود' });
      }

    } else if (req.user?.role !== 'owner' && req.user?.role !== 'barber') {
      return res.status(403).json({ success: false, error: 'غير مصرح لك بتحديث حالة الموعد' });
    }

    let updateQuery = supabase
      .from('appointments')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (req.user?.role === 'customer') {
      updateQuery = updateQuery.eq('customer_id', req.user.id);
    } else {
      updateQuery = updateQuery.eq('shop_id', getActiveShopId(req));
      if (req.user?.role === 'barber') {
        if (!req.user.barber_id) return res.status(403).json({ success: false, error: 'لا يوجد ملف حلاق مرتبط بهذا الحساب' });
        updateQuery = updateQuery.eq('barber_id', req.user.barber_id);
      }
    }
    const { data, error } = await updateQuery
      .select('*, barbers(name, name_ar), services(name, name_ar)')
      .maybeSingle();

    if (error?.code === '23505') {
      return res.status(409).json({ success: false, error: 'هذا الموعد حُجز للتو. يرجى اختيار وقت آخر.' });
    }
    if (error) throw error;
    if (!data) return res.status(404).json({ success: false, error: 'الموعد غير موجود' });

    return res.json({ success: true, data, message: 'تم تحديث حالة الموعد بنجاح' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// ─── GET /api/appointments/available-slots ────────────────────────────────────
// Public slot availability checker for booking
export async function getAvailableSlots(req, res) {
  try {
    const { shop_id, barber_id, date } = req.query;
    if (!date) {
      return res.status(400).json({ success: false, error: 'التاريخ مطلوب' });
    }

    const resolvedShopId = shop_id || '00000000-0000-0000-0000-000000000001';

    // Standard business hours: 09:00 to 20:30 (every 30 mins)
    const allSlots = [
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
      '12:00', '12:30', '14:00', '14:30', '15:00', '15:30',
      '16:00', '16:30', '17:00', '17:30', '18:00', '18:30',
      '19:00', '19:30', '20:00'
    ];

    let query = supabase
      .from('appointments')
      .select('appointment_time, barber_id')
      .eq('shop_id', resolvedShopId)
      .eq('appointment_date', date)
      .neq('status', 'cancelled');

    if (barber_id) {
      query = query.eq('barber_id', barber_id);
    }

    const { data: booked } = await query;
    const bookedTimes = new Set((booked || []).map((b) => b.appointment_time));

    const slotResults = allSlots.map((time) => ({
      time,
      available: !bookedTimes.has(time),
    }));

    return res.json({ success: true, data: slotResults, date });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
