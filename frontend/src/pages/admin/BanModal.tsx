import React, { useState } from 'react'
import { Ban, AlertTriangle, Clock } from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { cn } from '../../lib/utils'
import { tx } from '../../i18n'

interface BanModalProps {
  isOpen: boolean
  onClose: () => void
  account: { id: string; full_name: string; email: string; role: string } | null
  onConfirm: (payload: { id: string; reason: string; duration_hours: number | null }) => void
  loading?: boolean
}

const DURATION_PRESETS: Array<{ label: string; hours: number | null }> = [
  { label: 'حظر دائم', hours: null },
  { label: 'ساعة واحدة', hours: 1 },
  { label: '24 ساعة', hours: 24 },
  { label: '7 أيام', hours: 24 * 7 },
  { label: '30 يوماً', hours: 24 * 30 },
]

const REASON_PRESETS = [
  'مخالفة شروط الاستخدام',
  'حجوزات وهمية أو متكررة بدون حضور',
  'نشاط مشبوه أو محاولة اختراق',
  'عدم سداد المستحقات',
  'إساءة استخدام المنصة',
]

export const BanModal: React.FC<BanModalProps> = ({
  isOpen,
  onClose,
  account,
  onConfirm,
  loading = false,
}) => {
  const [reason, setReason] = useState('مخالفة شروط الاستخدام')
  const [durationHours, setDurationHours] = useState<number | null>(null)
  const [customHours, setCustomHours] = useState('')
  const [useCustom, setUseCustom] = useState(false)

  if (!account) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const resolvedHours = useCustom ? (Number(customHours) > 0 ? Number(customHours) : null) : durationHours
    onConfirm({
      id: account.id,
      reason: reason.trim() || tx('مخالفة شروط الاستخدام من قبل إدارة المنصة'),
      duration_hours: resolvedHours,
    })
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={tx('حظر الحساب وإيقافه فوراً')}
      description={tx('سيتم طرد المستخدم فوراً من جميع الأجهزة ومنعه من تسجيل الدخول')}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold text-white text-sm truncate">{account.full_name}</p>
            <p className="text-slate-300 font-mono text-[11px] truncate" dir="ltr">{account.email}</p>
            <p className="text-rose-300 text-[11px] mt-1">
              {tx('تنبيه: سيتم إنهاء كل جلسات هذا الحساب فوراً وإغلاق اتصالاته المباشرة.')}
            </p>
          </div>
        </div>

        {/* Ban Duration */}
        <div>
          <label className="block text-slate-300 font-bold mb-2 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{tx('مدة الحظر')}</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {DURATION_PRESETS.map((preset) => {
              const selected = !useCustom && durationHours === preset.hours
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setUseCustom(false)
                    setDurationHours(preset.hours)
                  }}
                  className={cn(
                    'px-2.5 py-2 rounded-xl border text-xs font-bold transition-all',
                    selected
                      ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                      : 'bg-ink-900 border-ink-600 text-slate-300 hover:border-slate-500'
                  )}
                >
                  {tx(preset.label)}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setUseCustom(true)}
              className={cn(
                'px-2.5 py-2 rounded-xl border text-xs font-bold transition-all',
                useCustom
                  ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                  : 'bg-ink-900 border-ink-600 text-slate-300 hover:border-slate-500'
              )}
            >
              {tx('مدة مخصصة')}
            </button>
          </div>

          {useCustom && (
            <div className="mt-2">
              <input
                type="number"
                min={1}
                step={1}
                value={customHours}
                onChange={(e) => setCustomHours(e.target.value)}
                placeholder={tx('عدد الساعات (مثال: 48)')}
                className="w-full bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
              />
            </div>
          )}
        </div>

        {/* Reason Presets */}
        <div>
          <label className="block text-slate-300 font-bold mb-2">{tx('سبب الحظر')}</label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(tx(preset))}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] border transition-colors',
                  reason === tx(preset)
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 font-semibold'
                    : 'bg-ink-900 border-ink-600 text-slate-400 hover:text-white'
                )}
              >
                {tx(preset)}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={tx('اكتب سبب الحظر الذي سيظهر للمستخدم عند محاولة الدخول...')}
            className="w-full bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-ink-900 border border-ink-600 text-slate-300 hover:text-white font-bold"
          >
            {tx('إلغاء')}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-50"
          >
            <Ban className="w-4 h-4" />
            <span>{loading ? tx('جاري الحظر...') : tx('تأكيد حظر الحساب')}</span>
          </button>
        </div>
      </form>
    </Modal>
  )
}
