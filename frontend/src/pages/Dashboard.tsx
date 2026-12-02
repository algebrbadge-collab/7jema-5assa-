import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  TrendingUp, Users, Scissors, Wallet, ArrowDownLeft,
  ArrowUpRight, DollarSign, AlertCircle, Trophy, Star,
  Share2, Copy, Check, QrCode, MessageCircle
} from 'lucide-react'
import toast from 'react-hot-toast'
import { StatCard } from '../components/ui/StatCard'
import { RevenueChart } from '../components/charts/RevenueChart'
import { ExpenseChart } from '../components/charts/ExpenseChart'
import { Badge } from '../components/ui/Badge'
import {
  useDashboardOverview,
  useDashboardBarberSummary,
  useRevenueChart,
  useExpenseBreakdown,
} from '../hooks/useDashboard'
import { formatTND, getLocalizedName } from '../lib/utils'
import { bookingLink } from '../lib/publicUrl'
import type { Period } from '../types'
import { cn } from '../lib/utils'

import { useAuth } from '../contexts/AuthContext'
import { useLocale } from '../contexts/LocaleContext'
import { BarberDashboard } from '../components/dashboard/BarberDashboard'
import { CustomerDashboard } from '../components/dashboard/CustomerDashboard'
import { SuperAdminDashboard } from './admin/SuperAdminDashboard'

const periodKeys: Period[] = ['today', 'week', 'month', 'year']

export const Dashboard: React.FC = () => {
  const { user, shop } = useAuth()
  const { direction, t, locale } = useLocale()

  if (user?.role === 'admin') {
    return <SuperAdminDashboard initialTab="overview" />
  }

  if (user?.role === 'barber') {
    return <BarberDashboard />
  }

  if (user?.role === 'customer') {
    return <CustomerDashboard />
  }

  const [period, setPeriod] = useState<Period>('month')
  const [copiedLink, setCopiedLink] = useState<string | null>(null)

  const { data: overview, isLoading: overviewLoading } = useDashboardOverview(period)
  const { data: barberSummary, isLoading: barbersLoading } = useDashboardBarberSummary(period)
  const { data: revenueChart, isLoading: chartLoading } = useRevenueChart(period)
  const { data: expenseBreakdown, isLoading: expenseLoading } = useExpenseBreakdown(period)

  const topBarber = barberSummary?.reduce((best, cur) =>
    (cur.total_revenue > (best?.total_revenue || 0)) ? cur : best, barberSummary[0]
  )

  const generalBookingUrl = bookingLink(shop?.slug)
  const shopName = getLocalizedName(shop, locale) || 'Barber Craft'

  const handleCopy = (url: string, key = 'general') => {
    navigator.clipboard.writeText(url)
    setCopiedLink(key)
    toast.success(t('copied') + '')
    setTimeout(() => setCopiedLink(null), 2500)
  }

  return (
    <div className="space-y-6 animate-fade-in" dir={direction}>
      {/* ── Period Selector Header ────────────────────────────────────────── */}
      <div data-tour="page-header" className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">{t('overviewTitle')}</h1>
          <p className="text-slate-400 text-xs sm:text-sm mt-0.5">{t('overviewSubtitle')}</p>
        </div>
        <div data-tour="period-tabs" className="flex gap-1 p-1 bg-ink-800 rounded-xl border border-ink-600 overflow-x-auto max-w-full">
          {periodKeys.map((key) => (
            <button
              key={key}
              onClick={() => setPeriod(key)}
              className={cn(
                'px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-200 whitespace-nowrap',
                period === key
                  ? 'bg-amber-500 text-[#ffffff] font-bold shadow-lg'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              {t(key)}
            </button>
          ))}
        </div>
      </div>

      {/* ── Owner Quick Share Booking Widget ─────────────────────────────── */}
      <div data-tour="booking-widget" className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-amber-500/15 border border-amber-500/30 p-4 sm:p-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 flex-shrink-0 shadow-md">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-white font-bold text-sm sm:text-base">{t('bookingLinkTitle')}</h3>
                <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 animate-pulse">
                  {t('liveAndActive')}
                </span>
              </div>
              <p className="text-slate-300 text-xs mt-0.5">
                {t('bookingLinkSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="flex-1 sm:flex-initial bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 truncate max-w-xs" dir="ltr">
              {generalBookingUrl}
            </div>

            <button
              onClick={() => handleCopy(generalBookingUrl, 'dash-main')}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-ink-900 hover:bg-slate-900 border border-ink-600 text-white text-xs font-bold transition flex items-center gap-1.5 active:scale-95"
              title={t('copy')}
            >
              {copiedLink === 'dash-main' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-amber-400" />}
              <span className="hidden sm:inline">{copiedLink === 'dash-main' ? t('copied') : t('copy')}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${shopName}\n${generalBookingUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-[#ffffff] text-xs font-bold transition flex items-center gap-1.5 shadow-md active:scale-95"
              title={t('whatsapp')}
            >
              <MessageCircle className="w-4 h-4" />
              <span className="hidden sm:inline">{t('whatsapp')}</span>
            </a>

            <Link
              to="/share"
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#ffffff] text-xs font-extrabold transition flex items-center gap-1.5 shadow-md active:scale-95 whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              <span>{t('qrAndBarberLinks')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── Top KPI Row ───────────────────────────────────────────────────── */}
      <div data-tour="kpi-main" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label={t('totalRevenue')}
          value={formatTND(overview?.total_revenue || 0)}
          icon={<TrendingUp className="w-5 h-5" />}
          color="green"
          loading={overviewLoading}
          subtitle={t('allServicesTotal')}
        />
        <StatCard
          label={t('barberCommissions')}
          value={formatTND(overview?.total_commission_earned || 0)}
          icon={<Users className="w-5 h-5" />}
          color="blue"
          loading={overviewLoading}
        />
        <StatCard
          label={t('shopShare')}
          value={formatTND(overview?.shop_gross_share || 0)}
          icon={<Scissors className="w-5 h-5" />}
          color="purple"
          loading={overviewLoading}
        />
        <StatCard
          label={t('netProfit')}
          value={formatTND(overview?.net_operating_profit || 0)}
          icon={<DollarSign className="w-5 h-5" />}
          color="amber"
          loading={overviewLoading}
        />
      </div>

      {/* ── Second KPI Row ────────────────────────────────────────────────── */}
      <div data-tour="kpi-cash" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label={t('totalCollected')}
          value={formatTND(overview?.total_collected || 0)}
          icon={<ArrowDownLeft className="w-5 h-5" />}
          color="green"
          loading={overviewLoading}
        />
        <StatCard
          label={t('paidToBarbers')}
          value={formatTND(overview?.total_paid_to_barbers || 0)}
          icon={<ArrowUpRight className="w-5 h-5" />}
          color="blue"
          loading={overviewLoading}
        />
        <StatCard
          label={t('paidExpenses')}
          value={formatTND(overview?.total_expenses_paid || 0)}
          icon={<Wallet className="w-5 h-5" />}
          color="red"
          loading={overviewLoading}
        />
        <StatCard
          label={t('cashBalance')}
          value={formatTND((overview?.total_collected || 0) - (overview?.total_paid_to_barbers || 0) - (overview?.total_expenses_paid || 0))}
          icon={<DollarSign className="w-5 h-5" />}
          color="gray"
          loading={overviewLoading}
        />
      </div>

      {/* ── Alert Row ─────────────────────────────────────────────────────── */}
      {((overview?.outstanding_barber_commissions || 0) > 0 || (overview?.outstanding_expenses || 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(overview?.outstanding_barber_commissions || 0) > 0 && (
            <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-4 flex items-center gap-3">
              <div className="p-2 bg-red-500/10 rounded-xl">
                <AlertCircle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-medium text-red-400">{t('unpaidBarberDues')}</p>
                <p className="text-base sm:text-lg font-bold text-red-300">{formatTND(overview?.outstanding_barber_commissions || 0)}</p>
              </div>
            </div>
          )}
          {(overview?.outstanding_expenses || 0) > 0 && (
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4 flex items-center gap-3">
              <div className="p-2 bg-amber-500/10 rounded-xl">
                <AlertCircle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-medium text-amber-400">{t('unpaidExpenses')}</p>
                <p className="text-base sm:text-lg font-bold text-amber-300">{formatTND(overview?.outstanding_expenses || 0)}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Charts Row ────────────────────────────────────────────────────── */}
      <div data-tour="charts" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Revenue Chart */}
        <div className="lg:col-span-2 bg-ink-800 rounded-2xl sm:rounded-3xl border border-ink-600 p-4 sm:p-6 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-white font-bold text-sm sm:text-base">{t('revenueChart')}</h3>
              <p className="text-slate-400 text-xs mt-0.5">{t('revenueVsCommission')}</p>
            </div>
          </div>
          <RevenueChart data={revenueChart || []} loading={chartLoading} />
        </div>

        {/* Expense Pie */}
        <div className="bg-ink-800 rounded-2xl sm:rounded-3xl border border-ink-600 p-4 sm:p-6 shadow-xl">
          <div className="mb-4">
            <h3 className="text-white font-bold text-sm sm:text-base">{t('expenseBreakdown')}</h3>
            <p className="text-slate-400 text-xs mt-0.5">{t('byOperationalCategory')}</p>
          </div>
          <ExpenseChart data={expenseBreakdown || []} loading={expenseLoading} />
        </div>
      </div>

      {/* ── Barber Summary + Top Barber ───────────────────────────────────── */}
      <div data-tour="barber-performance" className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Top Barber Highlight */}
        {topBarber && (
          <div className="bg-amber-500/15 rounded-2xl sm:rounded-3xl border border-amber-500/25 p-5 flex flex-col items-center text-center justify-center shadow-xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-500 flex items-center justify-center mb-3 shadow-lg">
              <Trophy className="w-7 h-7 text-black" />
            </div>
            <div className="flex items-center gap-1 mb-1">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span className="text-xs text-amber-400 font-bold">{t('topBarber')}</span>
            </div>
            <h3 className="text-white font-bold text-base mb-0.5">{getLocalizedName(topBarber.barber, locale)}</h3>
            <p className="text-amber-400 font-black text-xl">{formatTND(topBarber.total_revenue)}</p>
            <p className="text-slate-400 text-xs mt-1">{topBarber.service_count} {t('servicesCountLabel')}</p>

            <button
              onClick={() => handleCopy(`${generalBookingUrl}?barber=${topBarber.barber.id}`, `top-${topBarber.barber.id}`)}
              className="mt-3 px-3 py-1.5 rounded-xl bg-ink-900 hover:bg-slate-900 border border-ink-600 text-amber-400 text-xs font-semibold transition flex items-center gap-1.5"
            >
              {copiedLink === `top-${topBarber.barber.id}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink === `top-${topBarber.barber.id}` ? t('copied') : t('copy')}</span>
            </button>
          </div>
        )}

        {/* Barber Table & Mobile Cards */}
        <div className={cn('bg-ink-800 rounded-2xl sm:rounded-3xl border border-ink-600 shadow-xl overflow-hidden', topBarber ? 'lg:col-span-3' : 'lg:col-span-4')}>
          <div className="p-4 sm:p-5 border-b border-ink-600 flex items-center justify-between">
            <div>
              <h3 className="text-white font-bold text-sm sm:text-base">{t('barberPerformance')}</h3>
              <p className="text-slate-400 text-xs mt-0.5">{t('barberPerformanceSub')}</p>
            </div>
            <Link
              to="/share"
              className="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
            >
              <span>{t('shareLinks')}</span>
              <Share2 className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div>
            {barbersLoading ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-12 bg-slate-700/40 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : (barberSummary || []).length === 0 ? (
              <div className="py-12 text-center">
                <span aria-hidden="true" className="block w-12 ledger-rule" />
                <p className="text-slate-400 text-sm mt-2">{t('noBarberData')}</p>
              </div>
            ) : (
              <>
                {/* ── Mobile Card List (< md) ── */}
                <div className="block md:hidden divide-y divide-ink-600">
                  {(barberSummary || []).map((item) => {
                    const barberUrl = bookingLink(shop?.slug, item.barber.id)
                    const isCopied = copiedLink === `b-${item.barber.id}`
                    const barberName = getLocalizedName(item.barber, locale)

                    return (
                      <div key={item.barber.id} className="p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-blue-500 flex items-center justify-center text-[#ffffff] text-xs font-bold">
                              {(barberName || '?').charAt(0)}
                            </div>
                            <div>
                              <span className="text-sm text-[#ffffff] font-bold block">{barberName}</span>
                              <span className="text-[11px] text-slate-400">{item.service_count} {t('servicesCountLabel')}</span>
                            </div>
                          </div>

                          <button
                            onClick={() => handleCopy(barberUrl, `b-${item.barber.id}`)}
                            className="px-2.5 py-1.5 rounded-xl bg-ink-900 border border-ink-600 text-amber-400 text-xs font-bold transition flex items-center gap-1"
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{isCopied ? t('copied') : t('copy')}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-ink-900 p-2.5 rounded-xl text-center text-xs">
                          <div>
                            <span className="text-slate-400 block text-[10px]">{t('revenue')}</span>
                            <span className="font-bold text-emerald-400">{formatTND(item.total_revenue)}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">{t('commission')}</span>
                            <span className="font-bold text-blue-400">{formatTND(item.commission_earned)}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">{t('due')}</span>
                            <span className={cn('font-bold', item.outstanding > 0 ? 'text-red-400' : 'text-slate-300')}>
                              {item.outstanding > 0 ? formatTND(item.outstanding) : t('settled')}
                            </span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* ── Desktop Table (>= md) ── */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-ink-600 bg-ink-900/40">
                        {[t('barber'), t('services'), t('revenue'), t('commission'), t('due'), t('directBookingLink')].map((h, i) => (
                          <th key={i} className="text-xs text-slate-400 font-semibold px-4 py-3 text-start whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(barberSummary || []).map((item) => {
                        const barberUrl = bookingLink(shop?.slug, item.barber.id)
                        const isCopied = copiedLink === `b-${item.barber.id}`
                        const barberName = getLocalizedName(item.barber, locale)

                        return (
                          <tr key={item.barber.id} className="border-b border-ink-600/50 hover:bg-white/[0.02] transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-blue-500 flex items-center justify-center text-[#ffffff] text-xs font-bold">
                                  {(barberName || '?').charAt(0)}
                                </div>
                                <span className="text-sm text-[#ffffff] font-medium">{barberName}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-300 text-start">{item.service_count}</td>
                            <td className="px-4 py-3 text-sm text-emerald-400 font-bold text-start">{formatTND(item.total_revenue)}</td>
                            <td className="px-4 py-3 text-sm text-blue-400 text-start">{formatTND(item.commission_earned)}</td>
                            <td className="px-4 py-3 text-start">
                              {item.outstanding > 0 ? (
                                <span className="text-sm font-bold text-red-400">{formatTND(item.outstanding)}</span>
                              ) : (
                                <Badge variant="success">{t('settled')}</Badge>
                              )}
                            </td>
                            <td className="px-4 py-3 text-start">
                              <button
                                onClick={() => handleCopy(barberUrl, `b-${item.barber.id}`)}
                                className="px-3 py-1.5 rounded-xl bg-ink-900 hover:bg-slate-900 border border-ink-600 text-amber-400 hover:text-amber-300 text-xs font-semibold transition flex items-center gap-1.5"
                                title={t('copy')}
                              >
                                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{isCopied ? t('copied') : t('copy')}</span>
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
export default Dashboard
