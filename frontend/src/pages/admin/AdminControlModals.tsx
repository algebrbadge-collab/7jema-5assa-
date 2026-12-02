import React, { useEffect, useState } from 'react'
import { Check, Copy, KeyRound, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import { Modal } from '../../components/ui/Modal'
import { useResetAccountPassword, useUpdateAccountModeration, useUpdateShopByAdmin } from '../../hooks/useAdmin'
import { tx } from '../../i18n'

const inputCls =
  'w-full bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500'
const labelCls = 'block text-[11px] font-bold text-slate-400 mb-1'

export interface EditableAccount {
  id: string
  full_name: string
  email: string
  phone?: string | null
  role: string
  is_verified?: boolean
}

/**
 * Edit any account (name, email, phone, role, activation) and reset its
 * password. The password reset ends the account's sessions immediately.
 */
export const EditAccountModal: React.FC<{
  account: EditableAccount | null
  currentAdminId?: string
  onClose: () => void
}> = ({ account, currentAdminId, onClose }) => {
  const update = useUpdateAccountModeration()
  const reset = useResetAccountPassword()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('customer')
  const [verified, setVerified] = useState(true)
  const [newPassword, setNewPassword] = useState('')
  const [issuedPassword, setIssuedPassword] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!account) return
    setFullName(account.full_name || '')
    setEmail(account.email || '')
    setPhone(account.phone || '')
    setRole(account.role)
    setVerified(account.is_verified !== false)
    setNewPassword('')
    setIssuedPassword(null)
    setCopied(false)
  }, [account])

  if (!account) return null
  const isSelf = account.id === currentAdminId
  const isAdminAccount = account.role === 'admin'

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const changes: Record<string, unknown> = {}
    if (fullName.trim() !== account.full_name) changes.full_name = fullName.trim()
    if (email.trim().toLowerCase() !== String(account.email || '').toLowerCase()) changes.email = email.trim()
    if ((phone.trim() || null) !== (account.phone || null)) changes.phone = phone.trim()
    if (!isAdminAccount && role !== account.role) changes.role = role
    if (!isSelf && verified !== (account.is_verified !== false)) changes.is_verified = verified
    if (Object.keys(changes).length === 0) {
      toast(tx('لا توجد تغييرات لحفظها'))
      return
    }
    update.mutate({ id: account.id, ...changes }, { onSuccess: onClose })
  }

  const doReset = () => {
    if (newPassword && newPassword.trim().length < 8) {
      toast.error(tx('كلمة المرور يجب أن تكون 8 أحرف على الأقل'))
      return
    }
    reset.mutate(
      { id: account.id, new_password: newPassword.trim() || undefined },
      {
        onSuccess: (data) => {
          setIssuedPassword(data.temporary_password)
          setNewPassword('')
          toast.success(tx('تم تعيين كلمة المرور الجديدة وإنهاء جلسات الحساب'))
        },
      }
    )
  }

  const copy = async () => {
    if (!issuedPassword) return
    try {
      await navigator.clipboard.writeText(issuedPassword)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error(tx('تعذر النسخ، انسخها يدوياً'))
    }
  }

  return (
    <Modal
      isOpen={Boolean(account)}
      onClose={onClose}
      title={tx('تعديل الحساب: {0}', account.full_name)}
      description={tx('كل تغيير يُسجَّل في سجل النشاط باسمك')}
      size="lg"
    >
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="adm-edit-name">{tx('الاسم الكامل')}</label>
            <input id="adm-edit-name" className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} required />
          </div>
          <div>
            <label className={labelCls} htmlFor="adm-edit-email">{tx('البريد الإلكتروني')}</label>
            <input id="adm-edit-email" type="email" dir="ltr" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className={labelCls} htmlFor="adm-edit-phone">{tx('الهاتف')}</label>
            <input id="adm-edit-phone" dir="ltr" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
          </div>
          <div>
            <label className={labelCls} htmlFor="adm-edit-role">{tx('الدور')}</label>
            <select id="adm-edit-role" className={inputCls} value={role} onChange={(e) => setRole(e.target.value)} disabled={isAdminAccount}>
              {isAdminAccount && <option value="admin">{tx('مدير عام')}</option>}
              <option value="owner">{tx('صاحب صالون')}</option>
              <option value="barber">{tx('حلاق')}</option>
              <option value="customer">{tx('زبون')}</option>
            </select>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-ink-600 bg-ink-950 w-full cursor-pointer">
              <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} disabled={isSelf} className="accent-amber-500" />
              <span className="text-sm text-slate-200">{tx('الحساب مفعّل ويمكنه الدخول')}</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={update.isPending}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {update.isPending ? tx('جاري الحفظ...') : tx('حفظ التغييرات')}
          </button>
        </div>
      </form>

      {!isSelf && !isAdminAccount && (
        <div className="mt-5 pt-4 border-t border-ink-600 space-y-3">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-amber-400" />
              {tx('إعادة تعيين كلمة المرور')}
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tx('اتركها فارغة لتوليد كلمة مرور مؤقتة قوية. سيتم إخراج الحساب من كل أجهزته فوراً.')}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              dir="ltr"
              autoComplete="off"
              className={inputCls}
              placeholder={tx('كلمة مرور جديدة (اختياري)')}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              maxLength={128}
            />
            <button
              type="button"
              onClick={doReset}
              disabled={reset.isPending}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-ink-900 hover:bg-ink-700 border border-ink-600 text-amber-300 text-sm font-bold whitespace-nowrap disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              {reset.isPending ? tx('جاري التعيين...') : tx('تعيين كلمة المرور')}
            </button>
          </div>
          {issuedPassword && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
              <p className="text-[11px] text-emerald-300 font-bold">
                {tx('كلمة المرور الجديدة — أرسلها لصاحب الحساب، لن تظهر مرة أخرى:')}
              </p>
              <div className="flex items-center gap-2">
                <code dir="ltr" className="flex-1 font-mono text-base text-white bg-ink-950 rounded-lg px-3 py-2 select-all">{issuedPassword}</code>
                <button type="button" onClick={copy} className="icon-btn" aria-label={tx('نسخ')}>
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

export interface EditableShop {
  id: string
  name: string
  name_ar?: string | null
  phone?: string | null
  address?: string | null
  working_hours?: string | null
}

/** Edit a shop's public details (name, phone, address, hours). */
export const EditShopModal: React.FC<{ shop: EditableShop | null; onClose: () => void }> = ({ shop, onClose }) => {
  const update = useUpdateShopByAdmin()
  const [form, setForm] = useState({ name: '', name_ar: '', phone: '', address: '', working_hours: '' })

  useEffect(() => {
    if (!shop) return
    setForm({
      name: shop.name || '',
      name_ar: shop.name_ar || '',
      phone: shop.phone || '',
      address: shop.address || '',
      working_hours: shop.working_hours || '',
    })
  }, [shop])

  if (!shop) return null

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const changes: Record<string, string> = {}
    ;(Object.keys(form) as (keyof typeof form)[]).forEach((k) => {
      if (form[k].trim() !== String(shop[k] ?? '')) changes[k] = form[k].trim()
    })
    if (Object.keys(changes).length === 0) {
      toast(tx('لا توجد تغييرات لحفظها'))
      return
    }
    update.mutate({ id: shop.id, ...changes }, { onSuccess: onClose })
  }

  return (
    <Modal isOpen={Boolean(shop)} onClose={onClose} title={tx('تعديل بيانات الصالون')} description={shop.name_ar || shop.name} size="lg">
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls} htmlFor="adm-shop-name">{tx('الاسم (لاتيني)')}</label>
            <input id="adm-shop-name" dir="ltr" className={inputCls} value={form.name} onChange={set('name')} maxLength={200} required />
          </div>
          <div>
            <label className={labelCls} htmlFor="adm-shop-name-ar">{tx('الاسم بالعربية')}</label>
            <input id="adm-shop-name-ar" className={inputCls} value={form.name_ar} onChange={set('name_ar')} maxLength={200} />
          </div>
          <div>
            <label className={labelCls} htmlFor="adm-shop-phone">{tx('الهاتف')}</label>
            <input id="adm-shop-phone" dir="ltr" className={inputCls} value={form.phone} onChange={set('phone')} maxLength={30} />
          </div>
          <div>
            <label className={labelCls} htmlFor="adm-shop-hours">{tx('أوقات العمل')}</label>
            <input id="adm-shop-hours" className={inputCls} value={form.working_hours} onChange={set('working_hours')} maxLength={200} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="adm-shop-address">{tx('العنوان')}</label>
            <input id="adm-shop-address" className={inputCls} value={form.address} onChange={set('address')} maxLength={200} />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={update.isPending}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-sm font-bold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {update.isPending ? tx('جاري الحفظ...') : tx('حفظ التغييرات')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
