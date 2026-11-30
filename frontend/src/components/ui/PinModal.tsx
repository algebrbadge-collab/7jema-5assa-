import { useState, useEffect } from 'react'
import { ShieldCheck, X, Delete, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { apiClient } from '../../api/client'

import { tx } from '../../i18n'
interface PinModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (pinToken: string) => void
  title?: string
  description?: string
}

export function PinModal({
  isOpen,
  onClose,
  onSuccess,
  title = tx("تأكيد رمز الأمان (PIN)"),
  description = tx("هذا الإجراء محمي. يرجى إدخال رمز الأمان الشخصي المكون من 4 إلى 6 أرقام للمتابعة."),
}: PinModalProps) {
  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setPin('')
      setErrorMsg(null)
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleKeyPress = (digit: string) => {
    if (pin.length < 6) {
      setPin((prev) => prev + digit)
      setErrorMsg(null)
    }
  }

  const handleDelete = () => {
    setPin((prev) => prev.slice(0, -1))
    setErrorMsg(null)
  }

  const handleClear = () => {
    setPin('')
    setErrorMsg(null)
  }

  const handleSubmit = async (overridePin?: string) => {
    const finalPin = overridePin || pin
    if (finalPin.length < 4) {
      setErrorMsg(tx("رمز PIN يجب أن يتكون من 4 إلى 6 أرقام"))
      return
    }

    try {
      setLoading(true)
      setErrorMsg(null)
      const res = await apiClient.post('/auth/verify-pin', { pin: finalPin })
      const data = res.data

      if (data.pin_token) {
        sessionStorage.setItem('barbercraft_pin_token', data.pin_token)
        toast.success(tx("تم التحقق من الرمز بنجاح"))
        onSuccess(data.pin_token)
        onClose()
      }
    } catch (err: any) {
      setErrorMsg(err.message || tx("رمز PIN غير صحيح"))
      setPin('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141412]/45 backdrop-blur-sm">
      <div className="bg-ink-900 border border-ink-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl relative text-center">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 end-4 p-2 text-slate-400 hover:text-white rounded-full hover:bg-white/5 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Icon & Title */}
        <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
          <ShieldCheck className="w-7 h-7" />
        </div>

        <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
        <p className="text-xs text-slate-400 leading-relaxed mb-6 px-2">{description}</p>

        {/* PIN Indicators */}
        <div className="flex items-center justify-center gap-3 mb-6">
          {[0, 1, 2, 3, 4, 5].map((index) => {
            const isFilled = index < pin.length
            return (
              <div
                key={index}
                className={`w-4 h-4 rounded-full transition-all duration-200 ${
                  isFilled
                    ? 'bg-amber-600 scale-110 shadow-lg'
                    : 'bg-ink-800 border border-ink-600'
                }`}
              />
            )
          })}
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="mb-4 p-2.5 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5 mb-5 max-w-[260px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={loading}
              onClick={() => handleKeyPress(digit)}
              className="h-13 py-3 bg-ink-950 hover:bg-ink-800 active:scale-95 border border-ink-600/60 hover:border-amber-500/40 text-white text-lg font-bold rounded-2xl transition-all shadow-sm flex items-center justify-center"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={loading}
            onClick={handleClear}
            className="h-13 py-3 bg-ink-950 hover:bg-red-500/10 hover:border-red-500/30 text-slate-400 hover:text-red-400 text-xs font-semibold rounded-2xl border border-ink-600/60 transition-all flex items-center justify-center"
          >
            {tx("مسح الكل")}
          </button>
          <button
            key="0"
            type="button"
            disabled={loading}
            onClick={() => handleKeyPress('0')}
            className="h-13 py-3 bg-ink-950 hover:bg-ink-800 active:scale-95 border border-ink-600/60 hover:border-amber-500/40 text-white text-lg font-bold rounded-2xl transition-all shadow-sm flex items-center justify-center"
          >
            0
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleDelete}
            className="h-13 py-3 bg-ink-950 hover:bg-ink-800 active:scale-95 text-slate-400 hover:text-white rounded-2xl border border-ink-600/60 transition-all flex items-center justify-center"
          >
            <Delete className="w-5 h-5 rotate-180" />
          </button>
        </div>

        {/* Submit Button */}
        <button
          type="button"
          disabled={loading || pin.length < 4}
          onClick={() => handleSubmit()}
          className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl text-sm shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? (
            <div className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
          ) : (
            <span>{tx("تأكيد والدخول")}</span>
          )}
        </button>
      </div>
    </div>
  )
}
export default PinModal
