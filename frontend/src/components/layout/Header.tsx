import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CalendarDays, RefreshCw, Menu, Share2, Volume2, VolumeX, WifiOff } from 'lucide-react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../contexts/AuthContext'
import { useLocale } from '../../contexts/LocaleContext'
import { useRealtime, type RealtimeStatus } from '../../contexts/RealtimeContext'
import { cn } from '../../lib/utils'
import { HelpMenu } from '../tour/HelpMenu'

import { tx } from '../../i18n'
const pageTitleKeys: Record<string, Parameters<ReturnType<typeof useLocale>['t']>[0]> = {
  '/dashboard': 'dashboard',
  '/appointments': 'appointments',
  '/share': 'shareLink',
  '/barbers': 'barbers',
  '/transactions': 'transactions',
  '/expenses': 'expenses',
  '/settlements': 'settlements',
  '/reports': 'reports',
  '/quickEntry': 'quickEntry',
  '/quick-entry': 'quickEntry',
  '/invitations': 'invitations',
  '/security': 'security',
  '/settings': 'settings',
}

const adminPageTitles: Record<string, string> = {
  '/dashboard': 'مركز القيادة — المدير العام',
  '/admin': 'مركز القيادة — المدير العام',
  '/admin/accounts': 'إدارة الحسابات والحظر',
  '/admin/sessions': 'مراقبة الدخول والخروج والجلسات',
  '/admin/activity': 'سجل نشاط الزبائن والمستخدمين',
  '/admin/data': 'الصالونات وكافة بيانات المنصة',
}

interface HeaderProps {
  onOpenMobileMenu?: () => void
}

/** Re-render every `ms` so relative/clock text stays current. */
function useNow(ms: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

function relativeTime(from: Date | null, now: Date) {
  if (!from) return tx("لا أحداث بعد")
  const s = Math.max(0, Math.round((now.getTime() - from.getTime()) / 1000))
  if (s < 5) return tx("الآن")
  if (s < 60) return tx("منذ {0} ث", s)
  const m = Math.round(s / 60)
  if (m < 60) return tx("منذ {0} د", m)
  return tx("منذ {0} س", Math.round(m / 60))
}

const statusStyles = (): Record<RealtimeStatus, { chip: string; dot: string; label: string; hint: string }> => ({
  CONNECTED: {
    chip: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
    dot: 'bg-emerald-600',
    label: tx("مباشر"),
    hint: tx("متصل لحظياً — تظهر كل التغييرات فوراً"),
  },
  CONNECTING: {
    chip: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
    dot: 'bg-amber-600 animate-pulse',
    label: tx("جاري الاتصال"),
    hint: tx("جاري فتح الاتصال اللحظي..."),
  },
  RECONNECTING: {
    chip: 'bg-amber-500/10 border-amber-500/25 text-amber-300',
    dot: 'bg-amber-600 animate-pulse',
    label: tx("إعادة الاتصال"),
    hint: tx("انقطع الاتصال مؤقتاً، تتم إعادة المحاولة تلقائياً — انقر للمحاولة الآن"),
  },
  OFFLINE: {
    chip: 'bg-slate-500/10 border-slate-500/25 text-slate-300',
    dot: 'bg-slate-400',
    label: tx("غير متصل"),
    hint: tx("لا يوجد اتصال بالإنترنت — سيعود الاتصال تلقائياً"),
  },
  DISCONNECTED: {
    chip: 'bg-rose-500/10 border-rose-500/25 text-rose-300',
    dot: 'bg-rose-600',
    label: tx("منقطع"),
    hint: tx("الاتصال اللحظي متوقف — انقر لإعادة الاتصال"),
  },
  ERROR: {
    chip: 'bg-rose-500/10 border-rose-500/25 text-rose-300',
    dot: 'bg-rose-600',
    label: tx("خطأ"),
    hint: tx("تعذر فتح الاتصال اللحظي — انقر لإعادة المحاولة"),
  },
})

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const location = useLocation()
  const queryClient = useQueryClient()
  const isFetching = useIsFetching()
  const { user, isOwner, isAdmin } = useAuth()
  const { locale, options, setLocale, t } = useLocale()
  const { status, soundEnabled, toggleSound, reconnect, lastEventTime, retryInMs } = useRealtime()
  const now = useNow(1000)
  const title = isAdmin && adminPageTitles[location.pathname]
    ? tx(adminPageTitles[location.pathname])
    : t(pageTitleKeys[location.pathname] || 'dashboard')
  const style = statusStyles()[status]
  const isLive = status === 'CONNECTED'

  const timeStr = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  const dateStr = now.toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' })

  const tooltip = [
    style.hint,
    retryInMs ? tx("المحاولة التالية خلال {0} ث", Math.ceil(retryInMs / 1000)) : null,
    tx("آخر تحديث: {0}", relativeTime(lastEventTime, now)),
  ].filter(Boolean).join('\n')

  return (
    <header className="h-16 bg-ink-950/80 backdrop-blur-xl border-b border-white/[0.06] flex items-center justify-between px-3 sm:px-6 flex-shrink-0 sticky top-0 z-30">
      {/* Top progress bar while any query is fetching */}
      <div
        className={cn(
          'absolute top-0 inset-x-0 h-[2px] overflow-hidden transition-opacity duration-300',
          isFetching ? 'opacity-100' : 'opacity-0'
        )}
        aria-hidden="true"
      >
        <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-amber-400 to-transparent animate-[shimmer_1.1s_linear_infinite]" style={{ backgroundSize: '200% 100%' }} />
      </div>

      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          data-tour="menu-button"
          className="md:hidden icon-btn bg-white/[0.04] border-white/10"
          aria-label={tx("فتح القائمة الرئيسية")}
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h2 className="text-white font-bold text-base sm:text-lg leading-tight truncate">{title}</h2>
          <p className="text-slate-500 text-xs truncate tabular-nums">
            <span className="hidden sm:inline">{dateStr} — </span>
            {timeStr}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
        {/* Realtime connection status */}
        <button
          type="button"
          onClick={isLive ? undefined : reconnect}
          data-tour="live-status"
          className={cn(
            'flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-bold border transition-all',
            style.chip,
            !isLive && 'hover:brightness-125 cursor-pointer',
            isLive && 'cursor-default'
          )}
          title={tooltip}
          aria-label={`${style.label}. ${style.hint}`}
          aria-live="polite"
        >
          {status === 'OFFLINE' ? (
            <WifiOff className="w-3.5 h-3.5" />
          ) : isLive ? (
            <span className="live-dot" />
          ) : (
            <span className={cn('w-2 h-2 rounded-full', style.dot)} />
          )}
          <span className="hidden sm:inline">{style.label}</span>
          {isLive && lastEventTime && (
            <span className="hidden lg:inline font-medium text-emerald-400/70 tabular-nums">· {relativeTime(lastEventTime, now)}</span>
          )}
        </button>

        <button
          type="button"
          onClick={toggleSound}
          data-tour="sound-toggle"
          className={cn('icon-btn', soundEnabled && 'text-amber-300 bg-amber-500/10 border-amber-500/20')}
          title={soundEnabled ? tx("تنبيهات صوتية مفعلة (انقر للكتم)") : tx("تنبيهات صوتية مكتومة (انقر للتفعيل)")}
          aria-label={tx("تبديل التنبيهات الصوتية")}
          aria-pressed={soundEnabled}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        {isOwner && (
          <Link
            to="/share"
            data-tour="share-link"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 hover:bg-amber-500/20 text-xs font-bold transition-all"
            title={tx("مشاركة رابط الحجز")}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{tx("رابط الحجز")}</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => queryClient.invalidateQueries()}
          data-tour="refresh"
          className="icon-btn hidden sm:inline-flex"
          title={t('refresh')}
          aria-label={t('refresh')}
        >
          <RefreshCw className={cn('w-4 h-4', isFetching > 0 && 'animate-spin')} />
        </button>

        {!isAdmin && (
          <Link to="/appointments" className="icon-btn hidden sm:inline-flex" title={tx("الحجوزات")} aria-label={tx("الانتقال إلى الحجوزات")}>
            <CalendarDays className="w-4 h-4" />
          </Link>
        )}

        <HelpMenu />

        <select
          id="app-locale"
          data-tour="language"
          value={locale}
          onChange={(event) => setLocale(event.target.value as typeof locale)}
          className="max-w-20 sm:max-w-28 h-9 bg-white/[0.04] border border-white/10 text-slate-300 text-xs rounded-xl px-2 focus:outline-none focus:border-amber-500/70"
          aria-label={t('language')}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-ink-900">
              {option.label}
            </option>
          ))}
        </select>

        <div
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-600 flex items-center justify-center text-[#ffffff] text-sm font-black shadow-lg flex-shrink-0 ring-1 ring-white/20"
          title={user?.full_name}
        >
          {user?.full_name?.trim().charAt(0) || tx("ع")}
        </div>
      </div>
    </header>
  )
}
export default Header
