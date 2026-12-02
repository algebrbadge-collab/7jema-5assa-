import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { BrandMark } from '../../components/ui/BrandMark'
import { Lock, Mail, ArrowRight, Eye, EyeOff, KeyRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { apiClient } from '../../api/client'

import { tx } from '../../i18n'
export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  // Forgot password states
  const [showForgotModal, setShowForgotModal] = useState(false)
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request')
  const [forgotEmail, setForgotEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      toast.error(tx("يرجى إدخال البريد الإلكتروني وكلمة المرور"))
      return
    }

    try {
      setLoading(true)
      const { user } = await login(email, password)
      toast.success(tx("مرحباً بك مجدداً، {0}!", user.full_name))

      const origin = (location.state as any)?.from?.pathname
      if (origin) {
        navigate(origin, { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err: any) {
      toast.error(err.message || tx("فشل تسجيل الدخول"))
    } finally {
      setLoading(false)
    }
  }

  // Quick Demo Login helper
  const handleDemoLogin = async (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail)
    setPassword(demoPass)
    try {
      setLoading(true)
      const { user } = await login(demoEmail, demoPass)
      toast.success(tx("تم الدخول بنجاح بحساب: {0}", user.full_name))
      navigate('/dashboard', { replace: true })
    } catch (err: any) {
      toast.error(err.message || tx("فشل تسجيل الدخول التجريبي"))
    } finally {
      setLoading(false)
    }
  }

  // Forgot Password handlers
  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!forgotEmail) {
      toast.error(tx("أدخل بريدك الإلكتروني"))
      return
    }
    try {
      setForgotLoading(true)
      const res = await apiClient.post('/auth/forgot-password', { email: forgotEmail })
      toast.success(tx("تم إرسال رمز الاستعادة بنجاح"))
      if (res.data?.demo_reset_token) {
        setResetToken(res.data.demo_reset_token)
        toast(tx("رمز الاستعادة التجريبي تم تعبئته تلقائياً"), { icon: 'ℹ️' })
      }
      setForgotStep('reset')
    } catch (err: any) {
      toast.error(err.message || tx("فشل إرسال رمز الاستعادة"))
    } finally {
      setForgotLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetToken || !newPassword) {
      toast.error(tx("أدخل رمز الاستعادة وكلمة المرور الجديدة"))
      return
    }
    try {
      setForgotLoading(true)
      await apiClient.post('/auth/reset-password', {
        email: forgotEmail,
        reset_token: resetToken,
        new_password: newPassword,
      })
      toast.success(tx("تم تغيير كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول."))
      setShowForgotModal(false)
      setPassword(newPassword)
      setEmail(forgotEmail)
    } catch (err: any) {
      toast.error(err.message || tx("فشل تغيير كلمة المرور"))
    } finally {
      setForgotLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glow accents */}

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="flex justify-center mb-6">
          <Link to="/" className="flex items-center gap-3 group">
            <BrandMark size="lg" />
            <span className="text-2xl font-black text-white">Barber Craft</span>
          </Link>
        </div>

        <h2 className="text-center text-3xl font-black text-white tracking-tight">
          {tx("تسجيل الدخول إلى حسابك")}
        </h2>
        <p className="mt-2 text-center text-sm text-slate-400">
          {tx("ليس لديك حساب؟")}{' '}
          <Link to="/register?role=customer" className="font-semibold text-amber-400 hover:text-amber-300 transition-colors">
            {tx("إنشاء حساب زبون جديد")}
          </Link>
          {' '}{tx("أو")}{' '}
          <Link to="/register?role=owner" className="font-semibold text-slate-300 hover:text-white transition-colors underline">
            {tx("تسجيل صالون")}
          </Link>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-ink-900 border border-ink-800 py-8 px-6 shadow-2xl rounded-3xl sm:px-10">
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {tx("البريد الإلكتروني")}
              </label>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                  <Mail className="h-5 w-5" />
                </div>
                <input
                  type="text"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@barbercraft.com"
                  className="block w-full ps-11 pe-3.5 py-3 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent text-sm transition-all"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-slate-300">
                  {tx("كلمة المرور")}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(email)
                    setForgotStep('request')
                    setShowForgotModal(true)
                  }}
                  className="text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors"
                >
                  {tx("نسيت كلمة المرور؟")}
                </button>
              </div>
              <div className="relative rounded-xl shadow-sm">
                <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                  <Lock className="h-5 w-5" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full ps-11 pe-11 py-3 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent text-sm transition-all"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 end-0 pe-3.5 flex items-center text-slate-400 hover:text-slate-200 transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center gap-2 py-3.5 px-4 border border-transparent rounded-xl shadow-lg text-sm font-bold text-[#ffffff] bg-amber-500 hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all mt-6"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : (
                <>
                  <span>{tx("تسجيل الدخول")}</span>
                  <ArrowRight className="w-4 h-4 rotate-180" />
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Logins — development builds only (or when explicitly enabled) */}
          {(import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true') && (
          <div className="mt-8 pt-6 border-t border-ink-800">
            <p className="text-xs text-slate-400 text-center font-medium mb-3">
              {tx("دخول تجريبي سريع للتجربة والمراجعة:")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleDemoLogin('owner@ajjem.com', 'Owner123!')}
                className="py-2 px-2 bg-ink-800 hover:bg-amber-500/10 hover:border-amber-500/40 border border-ink-600 rounded-lg text-xs font-medium text-slate-300 hover:text-amber-400 transition-all text-center"
              >
                {tx("صاحب صالون")}
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('barber@ajjem.com', 'Barber123!')}
                className="py-2 px-2 bg-ink-800 hover:bg-amber-500/10 hover:border-amber-500/40 border border-ink-600 rounded-lg text-xs font-medium text-slate-300 hover:text-amber-400 transition-all text-center"
              >
                {tx("حلاق")}
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('customer@ajjem.com', 'Customer123!')}
                className="py-2 px-2 bg-ink-800 hover:bg-amber-500/10 hover:border-amber-500/40 border border-ink-600 rounded-lg text-xs font-medium text-slate-300 hover:text-amber-400 transition-all text-center"
              >
                {tx("زبون")}
              </button>
            </div>
          </div>
          )}
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141412]/45 backdrop-blur-sm">
          <div className="bg-ink-900 border border-ink-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-lg">{tx("استعادة كلمة المرور")}</h3>
                <p className="text-xs text-slate-400">{tx("استرجع حسابك بخطوات بسيطة وآمنة")}</p>
              </div>
            </div>

            {forgotStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <p className="text-sm text-slate-300">
                  {tx("أدخل بريدك الإلكتروني وسنرسل لك رمزاً مكوّناً من 8 خانات لإعادة تعيين كلمة المرور.")}
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">{tx("البريد الإلكتروني")}</label>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
                  >
                    {tx("إلغاء")}
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-[#ffffff] text-xs font-bold rounded-xl transition-all disabled:opacity-50"
                  >
                    {forgotLoading ? tx("جاري الإرسال...") : tx("إرسال الرمز")}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">{tx("رمز الاستعادة")}</label>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value.toUpperCase())}
                    placeholder="ABC12345"
                    className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white font-mono text-center tracking-widest text-sm focus:outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">{tx("كلمة المرور الجديدة")}</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={tx("8 أحرف على الأقل")}
                    className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setForgotStep('request')}
                    className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white"
                  >
                    {tx("رجوع")}
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-[#ffffff] text-xs font-bold rounded-xl transition-all disabled:opacity-50"
                  >
                    {forgotLoading ? tx("جاري الحفظ...") : tx("تعيين كلمة المرور")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
export default Login
