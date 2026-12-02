import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { BrandMark } from '../components/ui/BrandMark'
import {
  Scissors, Calendar, User, CheckCircle2, ChevronLeft
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { API_BASE_URL, apiClient } from '../api/client'
import { RealtimeStream } from '../lib/realtimeStream'
import { HelpMenu } from '../components/tour/HelpMenu'

import { tx } from '../i18n'
import { getLocalizedName } from '../lib/utils'
interface PublicShop {
  id: string
  name: string
  name_ar: string
  slug: string
  phone?: string
  address?: string
}

function todayISO() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().split('T')[0]
}

export function BookAppointment() {
  const { user, shop: authShop } = useAuth()
  const { shopSlug } = useParams<{ shopSlug?: string }>()
  const [searchParams] = useSearchParams()

  // Shop resolution: explicit slug link > logged-in user's shop
  const [shopInfo, setShopInfo] = useState<PublicShop | null>(null)
  const [shopError, setShopError] = useState<string | null>(null)
  const [shopErrorStatus, setShopErrorStatus] = useState<number | null>(null)
  const shopId = shopInfo?.id || user?.shop_id || null

  // Data states
  const [barbers, setBarbers] = useState<any[]>([])
  const [services, setServices] = useState<any[]>([])
  const [availableSlots, setAvailableSlots] = useState<{ time: string; available: boolean }[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [liveSlots, setLiveSlots] = useState(false)

  // Booking step
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [submitting, setSubmitting] = useState(false)
  const [confirmedBooking, setConfirmedBooking] = useState<any | null>(null)

  // Form selections
  const [selectedBarber, setSelectedBarber] = useState<string>(() => searchParams.get('barber') || '')
  const [selectedService, setSelectedService] = useState<any>(null)
  const [selectedDate, setSelectedDate] = useState<string>(todayISO)
  const [selectedTime, setSelectedTime] = useState<string>('')
  const [customerName, setCustomerName] = useState(user?.full_name || '')
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '')
  const [notes, setNotes] = useState('')
  const selectedTimeRef = useRef(selectedTime)
  selectedTimeRef.current = selectedTime

  const shopDisplayName = getLocalizedName(shopInfo) || getLocalizedName(authShop) || 'Ajjem'

  // Auto-fill customer profile data when authenticated
  useEffect(() => {
    if (user) {
      if (!customerName && user.full_name) setCustomerName(user.full_name)
      if (!customerPhone && user.phone) setCustomerPhone(user.phone)
    }
  }, [user])

  // Resolve the shop from the public link slug
  useEffect(() => {
    if (!shopSlug) return
    let alive = true
    apiClient
      .get(`/public/shops/${encodeURIComponent(shopSlug)}`)
      .then((res) => { if (alive) setShopInfo(res.data) })
      .catch((err) => {
        if (!alive) return
        setShopErrorStatus(err.status ?? 0)
        setShopError(err.message || tx("الصالون غير موجود"))
      })
    return () => { alive = false }
  }, [shopSlug])

  // Load barbers and services once the shop is known
  useEffect(() => {
    if (shopSlug && !shopInfo) return
    async function loadData() {
      try {
        const params = shopId ? { shop_id: shopId } : undefined
        const [barbersRes, servicesRes] = await Promise.all([
          apiClient.get('/barbers', { params }),
          apiClient.get('/services', { params }),
        ])
        setBarbers(barbersRes.data || [])
        setServices(servicesRes.data || [])
      } catch (err) {
        console.error('Error fetching barbers/services:', err)
      }
    }
    loadData()
  }, [shopId, shopSlug, shopInfo])

  const fetchSlots = useCallback(async (silent = false) => {
    if (!selectedDate || (shopSlug && !shopInfo)) return
    try {
      if (!silent) setLoadingSlots(true)
      const res = await apiClient.get('/appointments/available-slots', {
        params: {
          date: selectedDate,
          barber_id: selectedBarber || undefined,
          shop_id: shopId || undefined,
        },
      })
      const slots = res.data || []
      setAvailableSlots(slots)
      // If the chosen time was just taken by someone else, clear it and say so
      const current = selectedTimeRef.current
      if (current) {
        const match = slots.find((s: any) => s.time === current)
        if (!match?.available) {
          setSelectedTime('')
          if (silent) toast(tx("الموعد الذي اخترته حُجز للتو، اختر وقتاً آخر"), { icon: '⏱️', id: 'slot-taken' })
        }
      }
    } catch (err) {
      console.error('Error fetching slots:', err)
    } finally {
      if (!silent) setLoadingSlots(false)
    }
  }, [selectedDate, selectedBarber, shopId, shopSlug, shopInfo])

  // Load available slots whenever date or barber changes
  useEffect(() => {
    fetchSlots()
  }, [fetchSlots])

  // Live availability: signed-in users get shop events through the app-wide
  // stream; anonymous visitors subscribe to the public channel for this shop.
  useEffect(() => {
    const refresh = () => fetchSlots(true)
    window.addEventListener('ajjem:appointment-change', refresh)

    let stream: RealtimeStream | null = null
    if (shopId && !user) {
      stream = new RealtimeStream({
        url: `${API_BASE_URL}/realtime/public/${shopId}`,
        onMessage: (msg) => { if (msg.event === 'change') refresh() },
        onStatus: (s) => setLiveSlots(s === 'open'),
        onReconnected: refresh,
        fatalStatuses: [400, 404],
      })
      stream.start()
    } else if (user) {
      setLiveSlots(true)
    }

    // Safety net: refresh while visible even if streaming is blocked by a proxy
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, 60000)

    return () => {
      window.removeEventListener('ajjem:appointment-change', refresh)
      stream?.stop()
      clearInterval(poll)
    }
  }, [fetchSlots, shopId, user])

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error(tx("يرجى إدخال اسمك ورقم الهاتف لتأكيد الموعد"))
      return
    }

    try {
      setSubmitting(true)
      const payload = {
        shop_id: shopId || undefined,
        barber_id: selectedBarber || null,
        service_id: selectedService?.id || null,
        appointment_date: selectedDate,
        appointment_time: selectedTime,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        notes: notes.trim(),
      }

      const res = await apiClient.post('/appointments', payload)
      setConfirmedBooking(res.data)
      setStep(4)
      toast.success(tx("تم تأكيد حجزك بنجاح! نراك قريباً"))
    } catch (err: any) {
      if (err.status === 409) {
        setSelectedTime('')
        setStep(2)
        fetchSlots(true)
      }
      toast.error(err.message || tx("فشل تأكيد الحجز"))
    } finally {
      setSubmitting(false)
    }
  }

  if (shopSlug && !shopInfo && !shopError) {
    return (
      <div className="min-h-screen bg-ink-950 flex items-center justify-center p-6" role="status" aria-label={tx("جاري تحميل صفحة الحجز")}>
        <div className="max-w-xl w-full space-y-4">
          <div className="skeleton h-12 w-48 rounded-xl" />
          <div className="skeleton h-40 w-full rounded-2xl" />
          <div className="grid grid-cols-2 gap-3">
            <div className="skeleton h-20 rounded-xl" />
            <div className="skeleton h-20 rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  if (shopError) {
    return (
      <div className="min-h-screen bg-ink-950 text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full text-center space-y-4 glass-panel p-8">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 text-rose-300 flex items-center justify-center">
            <Scissors className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold">{shopErrorStatus === 404 || shopErrorStatus === 400 ? tx("رابط الحجز غير صالح") : tx("تعذر تحميل صفحة الحجز")}</h1>
          <p className="text-sm text-slate-400">{shopError}</p>
          {shopErrorStatus === 404 || shopErrorStatus === 400 ? (
            <Link to="/" className="btn-primary w-full">{tx("العودة للصفحة الرئيسية")}</Link>
          ) : (
            <button type="button" onClick={() => window.location.reload()} className="btn-primary w-full">{tx("إعادة المحاولة")}</button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white flex flex-col justify-between py-8 px-4 sm:px-6 lg:px-8">
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <header className="max-w-xl mx-auto w-full flex items-center justify-between pb-6 border-b border-ink-800">
        <Link to="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-bold text-lg text-white truncate">{shopDisplayName}</span>
        </Link>
        <div className="flex items-center gap-2">
        <HelpMenu compact />
        {user ? (
          <Link to="/dashboard" className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1">
            <span>{user.role === 'customer' ? tx("حسابي ومواعيدي") : tx("لوحة التحكم")}</span>
            <span>←</span>
          </Link>
        ) : (
          <div className="flex items-center gap-2.5">
            <Link to="/login" className="text-xs text-slate-300 hover:text-white font-medium">
              {tx("دخول الزبائن")}
            </Link>
            <span className="text-slate-600 text-xs">•</span>
            <Link to="/register?role=customer" className="text-xs text-amber-400 hover:text-amber-300 font-semibold">
              {tx("حساب زبون جديد")}
            </Link>
          </div>
        )}
        </div>
      </header>

      {/* ── Main Booking Card ─────────────────────────────────────────────── */}
      <main className="max-w-xl mx-auto w-full my-6 flex-1 flex flex-col justify-center">
        <div className="bg-ink-900 border border-ink-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
          {/* Header Title */}
          {step < 4 && (
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-black text-white">{tx("حجز موعد أونلاين")}</h1>
              <p className="text-xs text-slate-400 mt-1">{tx("اختر خدماتك والحلاق المفضل في بضع نقرات")}</p>

              {/* Progress Steps */}
              <div data-tour="book-progress" className="flex items-center justify-center gap-2 mt-4">
                {[1, 2, 3].map((s) => (
                  <div
                    key={s}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      step === s ? 'w-8 bg-amber-500' : step > s ? 'w-4 bg-emerald-500' : 'w-4 bg-ink-800'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── STEP 1: Select Service & Barber ────────────────────────────── */}
          {step === 1 && (
            <div className="space-y-5">
              {/* Choose Service */}
              <div data-tour="book-service">
                <label className="block text-xs font-bold text-slate-300 mb-2">{tx("اختر الخدمة المطلوبة *")}</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto ps-1">
                  {services.map((svc) => {
                    const isSelected = selectedService?.id === svc.id
                    return (
                      <div
                        key={svc.id}
                        onClick={() => setSelectedService(svc)}
                        className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500 shadow-md'
                            : 'bg-ink-950 border-ink-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="font-bold text-sm text-white">{getLocalizedName(svc)}</div>
                        <div className="flex items-center justify-between text-xs mt-1.5">
                          <span className="text-amber-400 font-bold">{Number(svc.price).toFixed(3)} {tx("د.ت")}</span>
                          <span className="text-slate-500">{svc.duration_minutes || 25} {tx("دقيقة")}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Choose Barber */}
              <div data-tour="book-barber">
                <label className="block text-xs font-bold text-slate-300 mb-2">{tx("اختر الحلاق المفضّل (اختياري)")}</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div
                    onClick={() => setSelectedBarber('')}
                    className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      selectedBarber === ''
                        ? 'bg-amber-500/10 border-amber-500 text-amber-400 font-bold'
                        : 'bg-ink-950 border-ink-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-xs">{tx("أي حلاق متاح")}</span>
                  </div>
                  {barbers.map((b) => (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBarber(b.id)}
                      className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                        selectedBarber === b.id
                          ? 'bg-amber-500/10 border-amber-500 text-amber-400 font-bold'
                          : 'bg-ink-950 border-ink-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <span className="text-xs truncate block">{getLocalizedName(b)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button data-tour="book-continue"
                type="button"
                disabled={!selectedService}
                onClick={() => setStep(2)}
                className="w-full mt-4 py-3 bg-amber-500 hover:bg-amber-400 text-[#ffffff] font-bold rounded-xl text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg flex items-center justify-center gap-2"
              >
                <span>{tx("المتابعة إلى التاريخ والوقت")}</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ── STEP 2: Select Date & Time Slot ────────────────────────────── */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Date Input */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-2">{tx("اختر تاريخ الحجز *")}</label>
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-4 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-[#ffffff] text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Time Slots Grid */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-300">{tx("اختر التوقيت المتاح *")}</label>
                  {loadingSlots ? (
                    <span className="text-[11px] text-amber-400 animate-pulse">{tx("جاري التحقق من التوافر...")}</span>
                  ) : liveSlots ? (
                    <span className="live-chip" title={tx("تتحدث المواعيد المتاحة تلقائياً فور حجزها")}>
                      <span className="live-dot" />
                      {tx("توافر مباشر")}
                    </span>
                  ) : null}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto ps-1">
                  {availableSlots.map(({ time, available }) => {
                    const isSelected = selectedTime === time
                    return (
                      <button
                        key={time}
                        type="button"
                        disabled={!available}
                        onClick={() => setSelectedTime(time)}
                        className={`py-2 px-1 text-center rounded-xl text-xs font-semibold transition-all ${
                          isSelected
                            ? 'bg-amber-500 text-[#ffffff] font-bold shadow-md'
                            : available
                            ? 'bg-ink-950 text-slate-200 border border-ink-800 hover:border-amber-500/40'
                            : 'bg-red-500/5 text-slate-600 border border-red-500/10 cursor-not-allowed line-through'
                        }`}
                      >
                        {time}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-1/3 py-3 border border-ink-600 text-slate-300 hover:text-white rounded-xl text-sm font-semibold transition-all"
                >
                  {tx("رجوع")}
                </button>
                <button
                  type="button"
                  disabled={!selectedTime}
                  onClick={() => setStep(3)}
                  className="w-2/3 py-3 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg flex items-center justify-center gap-2"
                >
                  <span>{tx("بيانات الاتصال")}</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 3: Customer Information & Final Confirmation ─────────── */}
          {step === 3 && (
            <form onSubmit={handleConfirmBooking} className="space-y-4">
              {/* Summary pill */}
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">{tx("الخدمة:")}</span>
                  <span className="font-bold text-white">{getLocalizedName(selectedService)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{tx("السعر:")}</span>
                  <span className="font-bold text-amber-400">{Number(selectedService?.price).toFixed(3)} {tx("د.ت")}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">{tx("التاريخ والوقت:")}</span>
                  <span className="font-bold text-white">{selectedDate} {tx("في تمام")} {selectedTime}</span>
                </div>
              </div>

              {/* Customer Account Indicator */}
              {user ? (
                <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {tx("مسجّل الدخول كـ")} <strong>{user.full_name}</strong> {tx("— سيتم ربط هذا الموعد بحسابك لتتبعه في أي وقت.")}
                  </span>
                </div>
              ) : (
                <div className="p-2.5 bg-ink-950 border border-ink-800 rounded-xl text-slate-300 text-xs flex items-center justify-between">
                  <span>{tx("لديك حساب زبون مسجل؟")}</span>
                  <Link to="/login" className="text-amber-400 font-bold hover:underline">
                    {tx("تسجيل الدخول للربط")}
                  </Link>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{tx("الاسم الكامل *")}</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={tx("محمد علي")}
                  className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{tx("رقم الهاتف الجوال *")}</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+216 98 123 456"
                  className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{tx("ملاحظات إضافية (اختياري)")}</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={tx("أي تفضيلات خاصة للقصة أو الحلاقة...")}
                  className="w-full px-3.5 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500 resize-none"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-1/3 py-3 border border-ink-600 text-slate-300 hover:text-white rounded-xl text-sm font-semibold transition-all"
                >
                  {tx("رجوع")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-2/3 py-3 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl text-sm transition-all disabled:opacity-40 shadow-lg flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{tx("تأكيد الحجز النهائي")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ── STEP 4: Success Ticket Screen ─────────────────────────────── */}
          {step === 4 && confirmedBooking && (
            <div className="text-center py-4 space-y-5">
              <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-3xl flex items-center justify-center mx-auto shadow-xl">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div>
                <h2 className="text-2xl font-black text-white">{tx("تم تأكيد حجزك بنجاح!")}</h2>
                <p className="text-xs text-slate-400 mt-1">
                  {tx("نحن في انتظارك، وتم إرسال تفاصيل الموعد لرقم هاتفك.")}
                </p>
              </div>

              {/* Ticket Details */}
              <div className="bg-ink-950 border border-ink-800 rounded-2xl p-5 text-start text-xs space-y-2.5">
                <div className="flex justify-between items-center pb-2 border-b border-ink-800">
                  <span className="text-slate-400">{tx("رقم الموعد:")}</span>
                  <span className="font-mono text-amber-400 font-bold">{confirmedBooking.id?.slice(0, 8)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">{tx("الزبون:")}</span>
                  <span className="font-bold text-white">{confirmedBooking.customer_name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">{tx("التاريخ:")}</span>
                  <span className="font-bold text-white">{confirmedBooking.appointment_date}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">{tx("التوقيت:")}</span>
                  <span className="font-bold text-amber-400 text-sm">{confirmedBooking.appointment_time}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-ink-800">
                  <span className="text-slate-400">{tx("السعر الإجمالي:")}</span>
                  <span className="font-black text-emerald-400 text-sm">
                    {Number(confirmedBooking.total_price || 0).toFixed(3)} {tx("د.ت")}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-2">
                {user ? (
                  <Link
                    to="/dashboard"
                    className="w-full py-3 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>{tx("متابعة هذا الحجز في حسابي الشخصي")}</span>
                  </Link>
                ) : (
                  <Link
                    to="/register?role=customer"
                    className="w-full py-3 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
                  >
                    <User className="w-4 h-4" />
                    <span>{tx("إنشاء حساب زبون لحفظ بياناتك ومتابعة الموعد")}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedBooking(null)
                    setSelectedTime('')
                    setStep(1)
                  }}
                  className="w-full py-2.5 bg-ink-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition-all"
                >
                  {tx("حجز موعد آخر")}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="text-center text-xs text-slate-500 py-3">
        {tx("مدعوم بنظام عجم Ajjem ©")} {new Date().getFullYear()}
      </footer>
    </div>
  )
}
export default BookAppointment
