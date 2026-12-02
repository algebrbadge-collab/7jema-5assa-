import React, { useState, useEffect } from 'react'
import {
  Shield, KeyRound, Lock, Smartphone, Laptop, LogOut, History,
  Eye, EyeOff, RefreshCw
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { apiClient } from '../api/client'

import { tx, getI18nLocale } from '../i18n'
export function SecuritySettings() {
  const { shop, refreshMe } = useAuth()

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [pwLoading, setPwLoading] = useState(false)

  // Change PIN State
  const [pinCurrentPw, setPinCurrentPw] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [pinLoading, setPinLoading] = useState(false)

  // PIN Toggles
  const [pinEnabled, setPinEnabled] = useState(shop?.pin_enabled ?? true)
  const [pinSettings, setPinSettings] = useState({
    require_for_reports: shop?.pin_settings?.require_for_reports ?? true,
    require_for_rates: shop?.pin_settings?.require_for_rates ?? true,
    require_for_void: shop?.pin_settings?.require_for_void ?? true,
  })
  const [toggleLoading, setToggleLoading] = useState(false)

  // Sessions and Logs
  const [sessions, setSessions] = useState<any[]>([])
  const [securityLogs, setSecurityLogs] = useState<any[]>([])
  const [loadingData, setLoadingData] = useState(false)
  const [dataError, setDataError] = useState(false)

  const fetchData = async () => {
    try {
      setLoadingData(true)
      const [sessRes, logsRes] = await Promise.all([
        apiClient.get('/auth/sessions'),
        apiClient.get('/auth/security-logs'),
      ])
      setSessions(sessRes.data || [])
      setSecurityLogs(logsRes.data || [])
      setDataError(false)
    } catch (err: any) {
      setDataError(true)
      toast.error(err?.message || tx("تعذر تحميل بيانات الأمان"))
    } finally {
      setLoadingData(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // 1. Handle Password Change
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentPassword || !newPassword) {
      toast.error(tx("يرجى ملء جميع حقول كلمة المرور"))
      return
    }
    if (newPassword.length < 8) {
      toast.error(tx("كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف"))
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error(tx("كلمتا المرور غير متطابقتين"))
      return
    }

    try {
      setPwLoading(true)
      await apiClient.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      })
      toast.success(tx("تم تغيير كلمة المرور بنجاح"))
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      fetchData()
    } catch (err: any) {
      toast.error(err.message || tx("فشل تغيير كلمة المرور"))
    } finally {
      setPwLoading(false)
    }
  }

  // 2. Handle PIN Change
  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pinCurrentPw || !newPin) {
      toast.error(tx("يرجى إدخال كلمة المرور الحالية ورمز PIN الجديد"))
      return
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      toast.error(tx("رمز PIN يجب أن يتكون من 4 إلى 6 أرقام"))
      return
    }
    if (newPin !== confirmPin) {
      toast.error(tx("رمز PIN وتأكيده غير متطابقين"))
      return
    }

    try {
      setPinLoading(true)
      await apiClient.post('/auth/change-pin', {
        current_password: pinCurrentPw,
        new_pin: newPin,
      })
      toast.success(tx("تم تحديث رمز PIN بنجاح"))
      setPinCurrentPw('')
      setNewPin('')
      setConfirmPin('')
      fetchData()
    } catch (err: any) {
      toast.error(err.message || tx("فشل تحديث رمز PIN"))
    } finally {
      setPinLoading(false)
    }
  }

  // 3. Handle PIN Toggles
  const handleTogglePin = async (enabledVal?: boolean, updatedSettings?: any) => {
    try {
      setToggleLoading(true)
      const nextEnabled = enabledVal !== undefined ? enabledVal : pinEnabled
      const nextSettings = updatedSettings || pinSettings
      await apiClient.post('/auth/toggle-pin', {
        enabled: nextEnabled,
        pin_settings: nextSettings,
      })
      if (enabledVal !== undefined) setPinEnabled(enabledVal)
      if (updatedSettings) setPinSettings(updatedSettings)
      toast.success(tx("تم حفظ إعدادات الأمان بنجاح"))
      refreshMe()
    } catch (err: any) {
      toast.error(err.message || tx("فشل تحديث الإعدادات"))
    } finally {
      setToggleLoading(false)
    }
  }

  // 4. Logout All Other Sessions
  const handleLogoutAll = async () => {
    if (!window.confirm(tx("هل أنت متأكد من رغبتك في تسجيل الخروج من كافة الأجهزة الأخرى؟"))) return
    try {
      await apiClient.post('/auth/logout-all')
      toast.success(tx("تم إنهاء الجلسات الأخرى بنجاح"))
      fetchData()
    } catch (err: any) {
      toast.error(err.message || tx("فشل إنهاء الجلسات"))
    }
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div data-tour="page-header">
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Shield className="w-7 h-7 text-amber-500" />
          {tx("مركز الأمان وإعدادات الحساب")}
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          {tx("تحكم في كلمات المرور، رمز الحماية PIN، والجلسات النشطة لحماية بيانات صالونك المالية.")}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── CARD 1: Personal Security PIN ─────────────────────────────────── */}
        <div data-tour="sec-pin" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">{tx("رمز الأمان الشخصي (PIN)")}</h3>
                <p className="text-xs text-slate-400">{tx("حماية العمليات الحساسة في الصالون")}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={toggleLoading}
              onClick={() => handleTogglePin(!pinEnabled)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                pinEnabled
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  : 'bg-ink-800 text-slate-400'
              }`}
            >
              {pinEnabled ? tx("مفعل") : tx("معطل")}
            </button>
          </div>

          {/* Granular Action Toggles */}
          <div data-tour="sec-pin-toggles" className="space-y-3 mb-6 bg-ink-950 p-4 rounded-2xl border border-ink-800">
            <p className="text-xs font-semibold text-slate-300 mb-2">{tx("طلب الرمز عند:")}</p>
            {[
              {
                id: 'require_for_reports',
                label: tx("عرض التقارير المالية والأرباح الصافية"),
              },
              {
                id: 'require_for_rates',
                label: tx("تعديل نسب عمولات الحلاقين"),
              },
              {
                id: 'require_for_void',
                label: tx("إلغاء المعاملات المسجلة"),
              },
            ].map((item) => (
              <label
                key={item.id}
                className="flex items-center justify-between text-xs text-slate-300 cursor-pointer select-none hover:text-white"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={(pinSettings as any)[item.id] ?? true}
                  disabled={!pinEnabled || toggleLoading}
                  onChange={(e) => {
                    const next = { ...pinSettings, [item.id]: e.target.checked }
                    handleTogglePin(pinEnabled, next)
                  }}
                  className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-ink-800 border-slate-700"
                />
              </label>
            ))}
          </div>

          {/* Change PIN Form */}
          <form onSubmit={handleChangePin} className="space-y-4">
            <h4 className="text-xs font-bold text-slate-300">{tx("تغيير رمز PIN")}</h4>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">{tx("كلمة مرور حسابك الحالية للتأكيد *")}</label>
              <input
                type="password"
                required
                value={pinCurrentPw}
                onChange={(e) => setPinCurrentPw(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                dir="ltr"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">{tx("رمز PIN الجديد (4-6 أرقام) *")}</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234"
                  className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white font-mono text-center tracking-widest text-sm focus:outline-none focus:border-amber-500"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">{tx("تأكيد الرمز الجديد *")}</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234"
                  className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white font-mono text-center tracking-widest text-sm focus:outline-none focus:border-amber-500"
                  dir="ltr"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={pinLoading}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl text-xs shadow-lg transition-all disabled:opacity-50"
            >
              {pinLoading ? tx("جاري الحفظ...") : tx("حفظ رمز PIN الجديد")}
            </button>
          </form>
        </div>

        {/* ── CARD 2: Change Password ───────────────────────────────────────── */}
        <div data-tour="sec-password" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-4 border-b border-ink-800 mb-5">
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-400">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">{tx("تغيير كلمة المرور")}</h3>
                <p className="text-xs text-slate-400">{tx("حافظ على أمان حسابك باستخدام كلمة مرور قوية")}</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">{tx("كلمة المرور الحالية *")}</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">{tx("كلمة المرور الجديدة (8 أحرف كحد أدنى) *")}</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full ps-3 pe-9 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 end-0 pe-3 flex items-center text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">{tx("تأكيد كلمة المرور الجديدة *")}</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-sm focus:outline-none focus:border-amber-500"
                  dir="ltr"
                />
              </div>
              <button
                type="submit"
                disabled={pwLoading}
                className="w-full py-2.5 bg-ink-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition-all disabled:opacity-50 mt-2"
              >
                {pwLoading ? tx("جاري التحديث...") : tx("تحديث كلمة المرور")}
              </button>
            </form>
          </div>

          {/* 2FA Placeholder Notice */}
          <div className="mt-6 pt-4 border-t border-ink-800 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              {tx("التحقق بخطوتين (2FA TOTP):")}
            </span>
            <span className="bg-ink-800 text-emerald-400 px-2.5 py-1 rounded-md font-mono text-[11px]">
              {tx("غير متاح حالياً")}
            </span>
          </div>
        </div>
      </div>

      {/* ── Active Sessions Section ─────────────────────────────────────────── */}
      <div data-tour="sec-sessions" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ink-800 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400">
              <Laptop className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">{tx("الجلسات والأجهزة النشطة")}</h3>
              <p className="text-xs text-slate-400">{tx("سجل بالأجهزة المسجل دخولها حالياً إلى حسابك")}</p>
            </div>
          </div>
          <button
            onClick={handleLogoutAll}
            className="flex items-center gap-2 px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl text-xs font-bold transition-all"
          >
            <LogOut className="w-4 h-4" />
            <span>{tx("تسجيل الخروج من جميع الأجهزة الأخرى")}</span>
          </button>
        </div>

        <div className="space-y-3">
          {loadingData ? (
            <p className="text-xs text-slate-500 text-center py-4">{tx("جارٍ تحميل الجلسات...")}</p>
          ) : dataError ? (
            <p className="text-xs text-red-400 text-center py-4">{tx("تعذر تحميل الجلسات. أعد المحاولة.")}</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">{tx("الجلسة الحالية فقط نشطة")}</p>
          ) : (
            sessions.map((sess, idx) => (
              <div
                key={sess.id || idx}
                className="flex items-center justify-between p-3.5 bg-ink-950 rounded-2xl border border-ink-800 text-xs"
              >
                <div className="flex items-center gap-3">
                  <Laptop className="w-4 h-4 text-slate-400" />
                  <div>
                    <span className="font-semibold text-white">
                      {sess.device_info?.includes('Mobile') ? tx("هاتف جوال") : tx("متصفح كمبيوتر")}
                    </span>
                    <span className="text-slate-500 mx-2">•</span>
                    <span className="text-slate-400 font-mono">{sess.ip_address}</span>
                  </div>
                </div>
                <div className="text-slate-400">
                  {sess.last_active_at ? new Date(sess.last_active_at).toLocaleString(getI18nLocale()) : tx("الآن")}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* ── Security Audit Logs Section ─────────────────────────────────────── */}
      <div data-tour="sec-log" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl">
        <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">{tx("سجل الأحداث الأمنية")}</h3>
              <p className="text-xs text-slate-400">{tx("تدقيق لعمليات تسجيل الدخول وتغييرات الأمان في صالونك")}</p>
            </div>
          </div>
          <button
            onClick={fetchData}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/5 transition-all"
            title={tx("تحديث السجل")}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {loadingData ? (
            <p className="text-xs text-slate-500 text-center py-4">{tx("جارٍ تحميل سجل الأمان...")}</p>
          ) : dataError ? (
            <p className="text-xs text-red-400 text-center py-4">{tx("تعذر تحميل سجل الأمان. أعد المحاولة.")}</p>
          ) : securityLogs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">{tx("لا توجد أحداث مسجلة بعد")}</p>
          ) : (
            securityLogs.slice(0, 8).map((log, idx) => (
              <div
                key={log.id || idx}
                className="flex items-center justify-between p-3 bg-ink-950 rounded-xl border border-ink-800 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      log.event_type.includes('SUCCESS')
                        ? 'bg-emerald-600'
                        : log.event_type.includes('FAIL') || log.event_type.includes('LOCKED')
                        ? 'bg-red-600'
                        : 'bg-amber-600'
                    }`}
                  />
                  <span className="font-mono text-slate-200">{log.event_type}</span>
                  {log.details?.email && (
                    <span className="text-slate-500">({log.details.email})</span>
                  )}
                </div>
                <div className="text-slate-500 font-mono text-[11px]">
                  {log.created_at ? new Date(log.created_at).toLocaleString(getI18nLocale()) : ''}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
export default SecuritySettings
