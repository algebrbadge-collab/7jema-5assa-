import React, { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BrandMark } from '../../components/ui/BrandMark'
import {
  Scissors, User, Mail, Phone, Lock, Eye, EyeOff, Building, MapPin,
  Clock, ShieldCheck, Check, ArrowLeft, Sparkles
} from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { apiClient } from '../../api/client'

import { tx } from '../../i18n'
export function Register() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialType = searchParams.get('role') === 'owner' ? 'owner' : 'customer'
  const [accountType, setAccountType] = useState<'customer' | 'owner'>(initialType)

  const { setAuth } = useAuth()
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  // Customer registration state
  const [custName, setCustName] = useState('')
  const [custPhone, setCustPhone] = useState('')
  const [custEmail, setCustEmail] = useState('')
  const [custPassword, setCustPassword] = useState('')
  const [custConfirmPassword, setCustConfirmPassword] = useState('')

  // Owner registration state
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Step 2: Shop Profile
  const [shopNameAr, setShopNameAr] = useState('')
  const [shopName, setShopName] = useState('')
  const [shopAddress, setShopAddress] = useState('')
  const [workingHours, setWorkingHours] = useState('08:00 - 21:00')
  const [description, setDescription] = useState('')

  // Step 3: Security PIN
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')

  // Customer submit
  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!custName.trim()) { toast.error(tx("يرجى إدخال اسمك الكامل")); return }
    if (!custPhone.trim()) { toast.error(tx("يرجى إدخال رقم هاتفك لتأكيد المواعيد")); return }
    if (!custEmail.trim() || !custEmail.includes('@')) { toast.error(tx("يرجى إدخال بريد إلكتروني صحيح")); return }
    if (custPassword.length < 8) { toast.error(tx("كلمة المرور يجب أن لا تقل عن 8 أحرف")); return }
    if (custPassword !== custConfirmPassword) { toast.error(tx("كلمتا المرور غير متطابقتين")); return }

    try {
      setLoading(true)
      const res = await apiClient.post('/auth/register-customer', {
        full_name: custName.trim(),
        email: custEmail.trim().toLowerCase(),
        phone: custPhone.trim(),
        password: custPassword,
      })

      const data = res.data
      if (data.token && data.user) {
        setAuth(data.token, data.user, null)
        toast.success(tx("مرحباً بك يا {0}! تم إنشاء حسابك بنجاح", data.user.full_name))
        navigate('/dashboard', { replace: true })
      }
    } catch (err: any) {
      toast.error(err.message || tx("فشل في إنشاء حساب الزبون"))
    } finally {
      setLoading(false)
    }
  }

  // Owner validation handlers
  const validateStep1 = () => {
    if (!fullName.trim()) { toast.error(tx("يرجى إدخال اسمك الكامل")); return false }
    if (!email.trim() || !email.includes('@')) { toast.error(tx("يرجى إدخال بريد إلكتروني صحيح")); return false }
    if (password.length < 8) { toast.error(tx("كلمة المرور يجب أن لا تقل عن 8 أحرف")); return false }
    if (password !== confirmPassword) { toast.error(tx("كلمتا المرور غير متطابقتين")); return false }
    return true
  }

  const validateStep2 = () => {
    if (!shopNameAr.trim()) { toast.error(tx("يرجى إدخال اسم الصالون")); return false }
    if (!shopAddress.trim()) { toast.error(tx("يرجى إدخال عنوان الصالون (المدينة / الحي)")); return false }
    return true
  }

  const validateStep3 = () => {
    if (!/^\d{4,6}$/.test(pin)) {
      toast.error(tx("رمز PIN يجب أن يتكون من 4 إلى 6 أرقام فقط"))
      return false
    }
    if (pin !== confirmPin) {
      toast.error(tx("رمز PIN وتأكيده غير متطابقين"))
      return false
    }
    return true
  }

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateStep3()) return

    try {
      setLoading(true)
      const payload = {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
        shop_name: shopName.trim() || shopNameAr.trim(),
        shop_name_ar: shopNameAr.trim(),
        shop_address: shopAddress.trim(),
        shop_phone: phone.trim(),
        working_hours: workingHours.trim(),
        description: description.trim(),
        pin: pin.trim(),
      }

      const res = await apiClient.post('/auth/register-owner', payload)
      const data = res.data
      if (data.token && data.user) {
        setAuth(data.token, data.user, data.shop)
        toast.success(tx("تم إنشاء صالونك وحسابك بنجاح! مرحباً بك في Barber Craft"))
        navigate('/dashboard', { replace: true })
      }
    } catch (err: any) {
      toast.error(err.message || tx("فشل في إنشاء الحساب"))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 text-white flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glow */}

      <div className="sm:mx-auto sm:w-full sm:max-w-lg relative z-10">
        <div className="flex justify-center mb-4">
          <Link to="/" className="flex items-center gap-3 group">
            <BrandMark size="lg" />
            <span className="text-2xl font-black text-white">Barber Craft</span>
          </Link>
        </div>

        <h2 className="text-center text-3xl font-black text-white tracking-tight">
          {accountType === 'customer' ? tx("إنشاء حساب زبون جديد") : tx("إنشاء صالون جديد")}
        </h2>
        <p className="mt-2 text-center text-sm text-slate-400">
          {tx("لديك حساب بالفعل؟")}{' '}
          <Link to="/login" className="font-semibold text-amber-400 hover:text-amber-300 transition-colors">
            {tx("سجّل الدخول هنا")}
          </Link>
        </p>

        {/* Account Type Tabs */}
        <div className="mt-6 flex items-center justify-center p-1 bg-ink-900 border border-ink-800 rounded-2xl">
          <button
            type="button"
            onClick={() => setAccountType('customer')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
              accountType === 'customer'
                ? 'bg-amber-500 text-[#ffffff] shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <User className="w-4 h-4" />
            <span>{tx("حساب زبون (حجز ومتابعة)")}</span>
          </button>
          <button
            type="button"
            onClick={() => setAccountType('owner')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition-all ${
              accountType === 'owner'
                ? 'bg-amber-500 text-[#ffffff] shadow-lg'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Building className="w-4 h-4" />
            <span>{tx("صاحب صالون (إدارة وموظفين)")}</span>
          </button>
        </div>

        {/* Step Progress Indicators for Owner Only */}
        {accountType === 'owner' && (
          <div className="flex items-center justify-between mt-6 mb-4 px-4">
            {[
              { n: 1, label: tx("بيانات الحساب") },
              { n: 2, label: tx("بيانات الصالون") },
              { n: 3, label: tx("رمز الأمان PIN") },
            ].map((s) => (
              <div key={s.n} className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    step === s.n
                      ? 'bg-amber-500 text-[#ffffff] shadow-lg scale-110'
                      : step > s.n
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-ink-800 text-slate-500'
                  }`}
                >
                  {step > s.n ? <Check className="w-4 h-4" /> : s.n}
                </div>
                <span className={`text-xs hidden sm:inline ${step === s.n ? 'text-amber-400 font-bold' : 'text-slate-400'}`}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-lg relative z-10 mt-4">
        <div className="bg-ink-900 border border-ink-800 py-8 px-6 shadow-2xl rounded-3xl sm:px-10">
          {/* ══════════════════════════════════════════════════════════════════════ */}
          {/* CUSTOMER REGISTRATION FORM */}
          {/* ══════════════════════════════════════════════════════════════════════ */}
          {accountType === 'customer' ? (
            <form onSubmit={handleCustomerSubmit} className="space-y-4">
              <div className="border-b border-ink-800 pb-3 mb-4">
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  {tx("بيانات حساب الزبون")}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {tx("احفظ بياناتك لتتبع مواعيدك القادمة وسجل زياراتك السابقة بكل يسر")}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("الاسم الكامل *")}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                    <User className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    required
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder={tx("بلال المنصوري")}
                    className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("رقم الهاتف *")}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                    <Phone className="h-4 w-4" />
                  </div>
                  <input
                    type="tel"
                    required
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="+216 55 999 888"
                    dir="ltr"
                    className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">{tx("يُستخدم لتأكيد الحجوزات وربط مواعيدك السابقة بحسابك")}</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("البريد الإلكتروني *")}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                    <Mail className="h-4 w-4" />
                  </div>
                  <input
                    type="text"
                    inputMode="email"
                    autoComplete="email"
                    required
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    placeholder="customer@example.com"
                    dir="ltr"
                    className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("كلمة المرور * (8 أحرف على الأقل)")}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={custPassword}
                    onChange={(e) => setCustPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full ps-10 pe-10 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 end-0 pe-3 flex items-center text-slate-500 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("تأكيد كلمة المرور *")}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                    <Lock className="h-4 w-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={custConfirmPassword}
                    onChange={(e) => setCustConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="pt-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black text-sm rounded-xl shadow-xl transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{tx("إنشاء حسابي ومتابعة المواعيد")}</span>
                      <ArrowLeft className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* ══════════════════════════════════════════════════════════════════ */
            /* OWNER REGISTRATION FORM */
            /* ══════════════════════════════════════════════════════════════════ */
            <>
              {/* STEP 1: Personal / Account Details */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="border-b border-ink-800 pb-3 mb-4">
                    <h3 className="font-bold text-white text-base flex items-center gap-2">
                      <User className="w-5 h-5 text-amber-400" />
                      {tx("معلومات المالك")}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">{tx("سوف تستخدم هذا البريد للدخول وإدارة الصالون")}</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("الاسم الكامل *")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <User className="h-4 w-4" />
                      </div>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={tx("محمد الهاني")}
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("البريد الإلكتروني *")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <Mail className="h-4 w-4" />
                      </div>
                      <input
                        type="text"
                        inputMode="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="owner@ajjem.com"
                        dir="ltr"
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("رقم الهاتف الشخصي")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <Phone className="h-4 w-4" />
                      </div>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+216 98 111 222"
                        dir="ltr"
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("كلمة المرور * (8 أحرف على الأقل)")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <Lock className="h-4 w-4" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full ps-10 pe-10 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 end-0 pe-3 flex items-center text-slate-500 hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("تأكيد كلمة المرور *")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <Lock className="h-4 w-4" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (validateStep1()) setStep(2)
                      }}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black text-sm rounded-xl shadow-xl transition-all"
                    >
                      <span>{tx("المتابعة إلى بيانات الصالون")}</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: Shop Details */}
              {step === 2 && (
                <div className="space-y-4">
                  <div className="border-b border-ink-800 pb-3 mb-4">
                    <h3 className="font-bold text-white text-base flex items-center gap-2">
                      <Building className="w-5 h-5 text-amber-400" />
                      {tx("بيانات الصالون")}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">{tx("تظهر لزبائنك على صفحة الحجز الأونلاين والتقارير")}</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("اسم الصالون بالعربية *")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <Scissors className="h-4 w-4" />
                      </div>
                      <input
                        type="text"
                        required
                        value={shopNameAr}
                        onChange={(e) => setShopNameAr(e.target.value)}
                        placeholder={tx("صالون الأناقة الملكية")}
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("اسم الصالون بالفرنسية / اللاتينية (اختياري)")}</label>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="Royal Elegance Barbershop"
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-start"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("عنوان وموقع الصالون *")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <MapPin className="h-4 w-4" />
                      </div>
                      <input
                        type="text"
                        required
                        value={shopAddress}
                        onChange={(e) => setShopAddress(e.target.value)}
                        placeholder={tx("شارع الحبيب بورقيبة، تونس العاصمة")}
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("ساعات العمل اليومية")}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none text-slate-500">
                        <Clock className="h-4 w-4" />
                      </div>
                      <input
                        type="text"
                        value={workingHours}
                        onChange={(e) => setWorkingHours(e.target.value)}
                        placeholder="08:00 - 21:00"
                        className="w-full ps-10 pe-3.5 py-2.5 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("وصف الصالون / ملاحظات للزبائن")}</label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={tx("أفضل تجربة حلاقة وعناية باللحية في قلب تونس...")}
                      className="w-full px-3.5 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="w-1/3 py-3 px-4 bg-ink-800 hover:bg-ink-600 text-slate-300 font-bold text-sm rounded-xl transition-all"
                    >
                      {tx("السابق")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (validateStep2()) setStep(3)
                      }}
                      className="w-2/3 flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black text-sm rounded-xl shadow-xl transition-all"
                    >
                      <span>{tx("المتابعة إلى رمز الأمان PIN")}</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: PIN Security Setup */}
              {step === 3 && (
                <form onSubmit={handleOwnerSubmit} className="space-y-4">
                  <div className="border-b border-ink-800 pb-3 mb-4">
                    <h3 className="font-bold text-white text-base flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-amber-400" />
                      {tx("تعيين رمز الحماية السري (PIN)")}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      {tx("رمز سري من 4 إلى 6 أرقام لحماية العمليات المالية والتقارير الحساسة في صالونك")}
                    </p>
                  </div>

                  <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-300 leading-relaxed">
                      {tx("هذا الرمز خاص بك وحدك كصاحب صالون لحماية إلغاء المعاملات وتعديل العمولات والاطلاع على الأرباح الصافية.")}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("رمز PIN المكون من 4 إلى 6 أرقام *")}</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••"
                      className="w-full text-center tracking-[1em] text-xl font-mono py-3 bg-ink-950 border border-ink-600 rounded-xl text-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">{tx("تأكيد رمز PIN *")}</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••"
                      className="w-full text-center tracking-[1em] text-xl font-mono py-3 bg-ink-950 border border-ink-600 rounded-xl text-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-3">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="w-1/3 py-3 px-4 bg-ink-800 hover:bg-ink-600 text-slate-300 font-bold text-sm rounded-xl transition-all"
                    >
                      {tx("السابق")}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-2/3 flex items-center justify-center gap-2 py-3 px-4 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black text-sm rounded-xl shadow-xl transition-all disabled:opacity-50"
                    >
                      {loading ? (
                        <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <span>{tx("إكمال التسجيل وتشغيل الصالون")}</span>
                          <Check className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
