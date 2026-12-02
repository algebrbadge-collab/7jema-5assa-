import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { tx } from '../../i18n'

/**
 * Persistent strip shown while the Super Admin controls a shop as its owner.
 * Makes the mode impossible to miss and gives a one-click way back.
 */
export const ActingShopBanner: React.FC = () => {
  const { actingAs, exitShop } = useAuth()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)

  if (!actingAs) return null

  const leave = async () => {
    setLeaving(true)
    try {
      await exitShop()
      navigate('/admin/data', { replace: true })
    } finally {
      setLeaving(false)
    }
  }

  return (
    <div
      role="status"
      className="sticky top-0 z-40 flex items-center gap-3 px-3 sm:px-6 py-2 bg-[#1b1a18] text-[#fbf8f2] text-xs sm:text-sm"
    >
      <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0" aria-hidden="true" />
      <p className="flex-1 min-w-0 truncate">
        <span className="font-bold">{tx('وضع التحكم الكامل')}</span>
        <span className="opacity-70"> — </span>
        {tx('أنت تدير صالون {0} بصلاحيات المالك. كل عملية تُسجَّل باسمك.', actingAs.shop_name)}
        {!actingAs.shop_active && (
          <span className="ms-2 inline-flex items-center rounded-md bg-rose-600/90 px-1.5 py-0.5 text-[11px] font-bold">
            {tx('الصالون معلّق')}
          </span>
        )}
      </p>
      <button
        type="button"
        onClick={leave}
        disabled={leaving}
        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#fbf8f2] text-[#1b1a18] font-bold hover:bg-amber-200 transition-colors disabled:opacity-60 flex-shrink-0"
      >
        <LogOut className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
        {tx('الخروج والعودة للوحة المدير')}
      </button>
    </div>
  )
}

export default ActingShopBanner
