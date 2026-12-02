import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Scissors, Calendar, Clock, Phone,
  Sparkles, ArrowLeft, Star, User,
  CalendarCheck, History, PlusCircle, Edit3, XCircle,
  AlertTriangle, Lock, Mail
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { apiClient } from '../../api/client'
import { Badge } from '../ui/Badge'
import { Modal } from '../ui/Modal'
import { formatTND, formatDate, getLocalizedName } from '../../lib/utils'

import { tx } from '../../i18n'
export const CustomerDashboard: React.FC = () => {
  const { user, refreshMe } = useAuth()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  // Profile Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileName, setProfileName] = useState(user?.full_name || '')
  const [profilePhone, setProfilePhone] = useState(user?.phone || '')

  // Password Change in Profile
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPasswordSection, setShowPasswordSection] = useState(false)

  // Cancel Appointment Confirmation Modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancellingAptId, setCancellingAptId] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const fetchCustomerData = async () => {
    try {
      setLoading(true)
      const res = await apiClient.get('/dashboard/overview')
      setData(res.data)
    } catch (err) {
      console.error('Error fetching customer portal data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCustomerData()

    // Real-time auto sync on appointment updates
    const handleRealtime = () => {
      fetchCustomerData()
    }
    window.addEventListener('ajjem:appointment-change', handleRealtime)
    window.addEventListener('ajjem:realtime-change', handleRealtime)
    return () => {
      window.removeEventListener('ajjem:appointment-change', handleRealtime)
      window.removeEventListener('ajjem:realtime-change', handleRealtime)
    }
  }, [])

  useEffect(() => {
    if (user) {
      setProfileName(user.full_name || '')
      setProfilePhone(user.phone || '')
    }
  }, [user])

  const upcoming = data?.upcoming_appointments || []
  const past = data?.past_appointments || []
  const services = data?.services || []

  // Handle Profile Update
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profileName.trim()) {
      toast.error(tx("الاسم لا يمكن أن يكون فارغاً"))
      return
    }

    try {
      setSavingProfile(true)
      await apiClient.put('/auth/profile', {
        full_name: profileName.trim(),
        phone: profilePhone.trim(),
      })

      if (showPasswordSection && currentPassword && newPassword) {
        if (newPassword.length < 8) {
          toast.error(tx("كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل"))
          setSavingProfile(false)
          return
        }
        await apiClient.post('/auth/change-password', {
          current_password: currentPassword,
          new_password: newPassword,
        })
        setCurrentPassword('')
        setNewPassword('')
        setShowPasswordSection(false)
      }

      await refreshMe()
      toast.success(tx("تم تحديث بياناتك بنجاح"))
      setShowEditModal(false)
      fetchCustomerData()
    } catch (err: any) {
      toast.error(err.message || tx("فشل تحديث البيانات"))
    } finally {
      setSavingProfile(false)
    }
  }

  // Handle Cancel Appointment
  const handleCancelAppointment = async () => {
    if (!cancellingAptId) return
    try {
      setCancelling(true)
      await apiClient.patch(`/appointments/${cancellingAptId}/status`, {
        status: 'cancelled',
      })
      toast.success(tx("تم إلغاء الموعد بنجاح"))
      setCancelModalOpen(false)
      setCancellingAptId(null)
      fetchCustomerData()
    } catch (err: any) {
      toast.error(err.message || tx("فشل إلغاء الموعد"))
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* ── Customer Hero Banner ───────────────────────────────────────────── */}
      <div data-tour="customer-hero" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 rounded-full px-3 py-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-amber-400 text-xs font-semibold">{tx("بوابة الزبائن — صالون الحلاقة")}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-white">
              {tx("مرحباً بك،")} {user?.full_name || tx("عزيزنا الزبون")}
            </h1>

            <p className="text-slate-300 text-sm max-w-xl leading-relaxed">
              {tx("تابع مواعيدك القادمة بكل سهولة، واحجز جلستك القادمة مع حلاقك المفضل في أسرع وقت دون انتظار.")}
            </p>

            {/* Customer Profile Badges */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300">
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span>{user?.full_name}</span>
              </div>
              {user?.phone && (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300 font-mono" dir="ltr">
                  <Phone className="w-3.5 h-3.5 text-amber-400" />
                  <span>{user.phone}</span>
                </div>
              )}
              {user?.email && (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.04] border border-white/10 text-slate-300">
                  <Mail className="w-3.5 h-3.5 text-amber-400" />
                  <span>{user.email}</span>
                </div>
              )}
              <button data-tour="customer-edit"
                type="button"
                onClick={() => setShowEditModal(true)}
                className="flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 font-bold transition-all"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{tx("تعديل بياناتي")}</span>
              </button>
            </div>
          </div>

          <div className="self-stretch sm:self-auto flex flex-col gap-2.5">
            <Link data-tour="customer-book"
              to="/book"
              className="inline-flex items-center justify-center gap-2.5 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black px-7 py-3.5 rounded-2xl text-base shadow-xl transition-all text-center"
            >
              <Scissors className="w-5 h-5" />
              <span>{tx("احجز موعداً جديداً")}</span>
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <Link
              to="/appointments"
              className="inline-flex items-center justify-center gap-2 border border-ink-600 text-slate-300 hover:text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors"
            >
              <Calendar className="w-4 h-4" />
              <span>{tx("سجل مواعيدي الكامل")}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── Quick Stats ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-ink-900 border border-ink-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 block font-medium">{tx("مواعيدك القادمة")}</span>
            <span className="text-2xl font-black text-[#ffffff] mt-1 block">
              {upcoming.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400">
            <CalendarCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-ink-900 border border-ink-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 block font-medium">{tx("الزيارات السابقة")}</span>
            <span className="text-2xl font-black text-[#ffffff] mt-1 block">
              {past.length}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
            <History className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-ink-900 border border-ink-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 block font-medium">{tx("حالة العضوية")}</span>
            <span className="text-lg font-bold text-amber-400 mt-1 block flex items-center gap-1">
              <Star className="w-4 h-4 fill-amber-400" />
              {tx("زبون وفيّ")}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
            <User className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* ── Upcoming Appointments ──────────────────────────────────────────── */}
      <div data-tour="customer-upcoming" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-[#ffffff] text-base">{tx("مواعيدك القادمة")}</h2>
              <p className="text-[11px] text-slate-400">{tx("تحديث لحظي لحالة حجزك في الصالون")}</p>
            </div>
          </div>
          <Link to="/book" className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1">
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{tx("حجز موعد جديد")}</span>
          </Link>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
            <div className="w-7 h-7 border-2 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
            <span className="text-xs">{tx("جاري تحميل مواعيدك...")}</span>
          </div>
        ) : upcoming.length === 0 ? (
          <div className="text-center py-10 px-4">
            <Calendar className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="font-bold text-[#ffffff] text-base">{tx("ليس لديك أي مواعيد قادمة")}</h3>
            <p className="text-slate-400 text-xs mt-1 max-w-sm mx-auto">
              {tx("احجز موعدك الآن واختر الحلاق والخدمة والوقت الذي يناسبك في دقيقة واحدة")}
            </p>
            <Link
              to="/book"
              className="mt-4 inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#ffffff] font-bold px-5 py-2.5 rounded-xl text-xs transition-all shadow-lg"
            >
              <Scissors className="w-4 h-4" />
              <span>{tx("احجز الآن")}</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcoming.map((apt: any) => (
              <div
                key={apt.id}
                className="p-5 bg-ink-950 border border-ink-800 rounded-2xl hover:border-amber-500/30 transition-all flex flex-col justify-between gap-4 shadow-lg"
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <span className="font-bold text-[#ffffff] text-base block">
                      {getLocalizedName(apt.services) || tx("خدمة حلاقة")}
                    </span>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-amber-400" />
                      {tx("الحلاق:")} <strong className="text-white">{getLocalizedName(apt.barbers) || tx("حلاق الصالون")}</strong>
                    </p>
                    {apt.barbers?.phone && (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1" dir="ltr">
                        <Phone className="w-3 h-3 text-slate-500" />
                        <span>{apt.barbers.phone}</span>
                      </p>
                    )}
                  </div>
                  <Badge variant={apt.status === 'confirmed' ? 'success' : 'amber'}>
                    {apt.status === 'confirmed' ? tx("مؤكد") : apt.status === 'pending' ? tx("معلق") : apt.status}
                  </Badge>
                </div>

                <div className="flex items-center justify-between text-xs pt-3 border-t border-ink-800">
                  <div className="flex items-center gap-3 text-slate-300">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {formatDate(apt.appointment_date)}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      {apt.appointment_time}
                    </span>
                  </div>
                  <span className="font-bold text-emerald-400">
                    {formatTND(apt.total_price || apt.services?.price || 0)}
                  </span>
                </div>

                {/* Cancel button */}
                {apt.status === 'confirmed' && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setCancellingAptId(apt.id)
                        setCancelModalOpen(true)
                      }}
                      className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 hover:underline"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{tx("إلغاء هذا الموعد")}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Past Appointments History ──────────────────────────────────────── */}
      {past.length > 0 && (
        <div data-tour="customer-history" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                <History className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-[#ffffff] text-base">{tx("سجل زياراتك السابقة")}</h2>
                <p className="text-[11px] text-slate-400">{tx("جميع الخدمات التي تلقيتها في الصالون")}</p>
              </div>
            </div>
            <Link to="/appointments" className="text-xs text-slate-400 hover:text-white">
              {tx("عرض الكل ←")}
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-ink-950 text-slate-400 border-b border-ink-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">{tx("التاريخ")}</th>
                  <th className="py-3 px-4 font-semibold">{tx("الخدمة")}</th>
                  <th className="py-3 px-4 font-semibold">{tx("الحلاق")}</th>
                  <th className="py-3 px-4 font-semibold">{tx("المبلغ")}</th>
                  <th className="py-3 px-4 font-semibold">{tx("الحالة")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {past.slice(0, 5).map((apt: any) => (
                  <tr key={apt.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4 text-slate-300">
                      {formatDate(apt.appointment_date)} ({apt.appointment_time})
                    </td>
                    <td className="py-3 px-4 font-bold text-white">
                      {getLocalizedName(apt.services) || tx("خدمة حلاقة")}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {getLocalizedName(apt.barbers) || tx("غير محدد")}
                    </td>
                    <td className="py-3 px-4 font-bold text-emerald-400">
                      {formatTND(apt.total_price || apt.services?.price || 0)}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        apt.status === 'completed'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : apt.status === 'cancelled'
                          ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          : 'bg-slate-800 text-slate-300'
                      }`}>
                        {apt.status === 'completed' ? tx("مكتمل") : apt.status === 'cancelled' ? tx("ملغي") : apt.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Salon Services Catalog ─────────────────────────────────────────── */}
      <div data-tour="customer-services" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
              <Scissors className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-white text-base">{tx("خدمات الصالون والأسعار")}</h2>
              <p className="text-xs text-slate-400">{tx("اختر خدمتك واحجز مباشرة")}</p>
            </div>
          </div>
          <Link to="/book" className="text-xs text-amber-400 hover:text-amber-300 font-semibold">
            {tx("حجز فوري ←")}
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((svc: any) => (
            <div
              key={svc.id}
              className="p-4 bg-ink-950 border border-ink-800 rounded-2xl hover:border-amber-500/30 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-bold text-white text-sm">
                    {getLocalizedName(svc)}
                  </h3>
                  <span className="text-sm font-bold text-amber-400 font-mono">
                    {formatTND(svc.price)}
                  </span>
                </div>
                {svc.description && (
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {svc.description}
                  </p>
                )}
                {svc.duration_minutes && (
                  <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {tx("المدة التقريبية:")} {svc.duration_minutes} {tx("دقيقة")}
                  </p>
                )}
              </div>

              <Link
                to="/book"
                className="mt-4 w-full py-2 px-3 bg-ink-800 hover:bg-amber-500 hover:text-black border border-ink-600 rounded-xl text-xs font-bold text-slate-300 transition-all text-center"
              >
                {tx("احجز هذه الخدمة")}
              </Link>
            </div>
          ))}
        </div>
      </div>

      {/* ── Modal: Edit Profile & Password ─────────────────────────────────── */}
      <Modal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={tx("تعديل بيانات حسابي الشخصي")}
      >
        <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{tx("الاسم الكامل *")}</label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{tx("رقم الهاتف *")}</label>
            <input
              type="tel"
              required
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              dir="ltr"
              className="w-full bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500 text-start"
              placeholder="+216 55 999 888"
            />
            <p className="text-[10px] text-slate-500 mt-1">{tx("يُستخدم لتأكيد مواعيدك في الصالون والاتصال بك عند الحاجة")}</p>
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{tx("البريد الإلكتروني (للدخول)")}</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              dir="ltr"
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-slate-500 cursor-not-allowed text-start"
            />
          </div>

          {/* Change Password toggle */}
          <div className="pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setShowPasswordSection(!showPasswordSection)}
              className="text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{showPasswordSection ? tx("إلغاء تغيير كلمة المرور") : tx("هل ترغب في تغيير كلمة المرور؟")}</span>
            </button>

            {showPasswordSection && (
              <div className="mt-3 space-y-3 p-3.5 bg-ink-950 rounded-xl border border-ink-600">
                <div>
                  <label className="block text-slate-300 mb-1">{tx("كلمة المرور الحالية *")}</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-ink-800 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">{tx("كلمة المرور الجديدة * (8 أحرف على الأقل)")}</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-ink-800 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-3">
            <button
              type="button"
              onClick={() => setShowEditModal(false)}
              className="px-4 py-2 bg-ink-800 hover:bg-ink-600 text-slate-300 font-bold rounded-xl"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black rounded-xl shadow-lg disabled:opacity-50"
            >
              {savingProfile ? tx("جاري الحفظ...") : tx("حفظ التعديلات")}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Confirm Cancellation ───────────────────────────────────── */}
      <Modal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title={tx("تأكيد إلغاء الموعد")}
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-3 p-3 bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-300">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <p className="leading-relaxed">
              {tx("هل أنت متأكد من رغبتك في إلغاء هذا الموعد؟ سيتم إفراغ الوقت في جدول الصالون ليتمكن زبون آخر من حجزه.")}
            </p>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCancelModalOpen(false)}
              className="px-4 py-2 bg-ink-800 hover:bg-ink-600 text-slate-300 font-bold rounded-xl"
            >
              {tx("التراجع")}
            </button>
            <button
              type="button"
              onClick={handleCancelAppointment}
              disabled={cancelling}
              className="px-5 py-2 bg-rose-400 hover:bg-rose-500 text-[#ffffff] font-bold rounded-xl shadow-lg disabled:opacity-50"
            >
              {cancelling ? tx("جاري الإلغاء...") : tx("تأكيد الإلغاء")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default CustomerDashboard
