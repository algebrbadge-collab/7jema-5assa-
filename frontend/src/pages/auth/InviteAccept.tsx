import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { BrandMark } from '../../components/ui/BrandMark'
import { Lock, Mail, Phone, Eye, EyeOff, CheckCircle2, AlertTriangle, Building2, Percent } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { apiClient } from '../../api/client'

import { tx } from '../../i18n'
import { getLocalizedName } from '../../lib/utils'
export function InviteAccept() {
  const { token } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const { setAuth } = useAuth()

  const [invitation, setInvitation] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    async function fetchInvite() {
      try {
        setLoading(true)
        const res = await apiClient.get(`/invitations/verify/${token}`)
        const data = res.data
        setInvitation(data)
        if (data.email) setEmail(data.email)
        if (data.phone) setPhone(data.phone)
      } catch (err: any) {
        setErrorMsg(err.message || tx("رابط الدعوة غير صالح أو منتهي الصلاحية"))
      } finally {
        setLoading(false)
      }
    }
    if (token) fetchInvite()
  }, [token])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password || password.length < 8) {
      toast.error(tx("كلمة المرور يجب أن لا تقل عن 8 أحرف"))
      return
    }
    if (password !== confirmPassword) {
      toast.error(tx("كلمتا المرور غير متطابقتين"))
      return
    }

    try {
      setSubmitting(true)
      const res = await apiClient.post(`/invitations/accept/${token}`, {
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim(),
      })

      const data = res.data
      if (data.token && data.user) {
        setAuth(data.token, data.user, data.shop || invitation?.shop || null)
        toast.success(tx("مرحباً بك في الفريق، {0}!", data.user.full_name))
        navigate('/dashboard', { replace: true })
      }
    } catch (err: any) {
      toast.error(err.message || tx("فشل قبول الدعوة"))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-ink-950 text-white flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin mb-4" />
        <p className="text-slate-400 text-sm">{tx("جاري التحقق من رابط الدعوة...")}</p>
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-ink-950 text-white flex flex-col items-center justify-center p-4">
        <div className="bg-ink-900 border border-ink-800 max-w-md w-full p-8 rounded-3xl text-center shadow-2xl">
          <div className="w-14 h-14 bg-red-500/10 text-red-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">{tx("تعذر تفعيل الدعوة")}</h2>
          <p className="text-slate-400 text-sm leading-relaxed mb-6">{errorMsg}</p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 py-3 px-6 bg-ink-800 hover:bg-ink-600 text-white text-sm font-semibold rounded-xl transition-all"
          >
            {tx("الانتقال إلى صفحة الدخول")}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glow */}

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="flex justify-center mb-4">
          <BrandMark size="lg" />
        </div>

        <h2 className="text-center text-3xl font-black text-white tracking-tight">
          {tx("انضم إلى فريق العمل")}
        </h2>
        <p className="mt-2 text-center text-sm text-slate-400">
          {tx("تمت دعوتك كحلاق محترف للانضمام إلى صالون Barber Craft")}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-ink-900 border border-ink-800 py-8 px-6 shadow-2xl rounded-3xl sm:px-10">
          {/* Shop and barber badge */}
          <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-2xl mb-6">
            <div className="flex items-center gap-3 mb-2">
              <Building2 className="w-5 h-5 text-amber-400" />
              <div>
                <span className="text-xs text-slate-400">{tx("الصالون:")}</span>
                <p className="text-sm font-bold text-white">
                  {getLocalizedName(invitation?.shop) || tx("صالون Barber Craft")}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-amber-500/10">
              <span className="text-slate-400">{tx("الحلاق:")} <strong className="text-white">{invitation?.barber_name}</strong></span>
              <span className="flex items-center gap-1 font-bold text-amber-400">
                <Percent className="w-3.5 h-3.5" />
                {tx("نسبة العمولة:")} {invitation?.commission_rate}%
              </span>
            </div>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("البريد الإلكتروني للولوج *")}</label>
              <div className="relative">
                <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="barber@barbercraft.com"
                  className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("رقم الهاتف الجوال")}</label>
              <div className="relative">
                <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                  <Phone className="h-4 w-4" />
                </div>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+216 98 000 000"
                  className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("كلمة المرور الجديدة *")}</label>
              <div className="relative">
                <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                  <Lock className="h-4 w-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tx("8 أحرف على الأقل")}
                  className="w-full ps-10 pe-9 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 end-0 pe-3 flex items-center text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("تأكيد كلمة المرور *")}</label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                dir="ltr"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-4 flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl text-sm shadow-lg transition-all disabled:opacity-50"
            >
              {submitting ? (
                <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{tx("تفعيل الحساب والدخول للصالون")}</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
export default InviteAccept
