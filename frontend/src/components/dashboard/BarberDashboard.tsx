import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { BrandMark } from '../ui/BrandMark'
import {
  Scissors, Wallet, Calendar, Zap, TrendingUp,
  Clock, CheckCircle2, ArrowLeft,
  DollarSign, Sparkles, AlertCircle, RefreshCw
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useLocale } from '../../contexts/LocaleContext'
import { apiClient } from '../../api/client'
import { StatCard } from '../ui/StatCard'
import { Badge } from '../ui/Badge'
import { formatTND, formatDateTime, cn, getLocalizedName } from '../../lib/utils'
import type { Period } from '../../types'

import { tx } from '../../i18n'
const periodKeys: Period[] = ['today', 'week', 'month', 'year']

export const BarberDashboard: React.FC = () => {
  const { user, shop } = useAuth()
  const { t } = useLocale()
  const periods = periodKeys.map((key) => ({ key, label: t(key) }))
  const [period, setPeriod] = useState<Period>('month')
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)

  const fetchBarberData = async () => {
    try {
      setLoading(true)
      const res = await apiClient.get('/dashboard/overview', {
        params: { period }
      })
      setData(res.data)
    } catch (err) {
      console.error('Error fetching barber dashboard:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBarberData()

    const handleRealtime = () => {
      fetchBarberData()
    }
    window.addEventListener('ajjem:realtime-change', handleRealtime)
    window.addEventListener('ajjem:appointment-change', handleRealtime)
    return () => {
      window.removeEventListener('ajjem:realtime-change', handleRealtime)
      window.removeEventListener('ajjem:appointment-change', handleRealtime)
    }
  }, [period])

  const barber = data?.barber
  const todayAppointments = data?.today_appointments || []
  const recentTransactions = data?.recent_transactions || []

  const servicesCount = data?.my_services_count || data?.transaction_count || 0
  const totalRevenue = data?.my_total_revenue || 0
  const commissionEarned = data?.my_commission_earned || 0
  const outstandingCommission = data?.my_outstanding_commission || 0

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Barber Welcome & Period Filter */}
      <div data-tour="barber-hero" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl relative overflow-hidden">

        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <BrandMark size="lg" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-white">
                  {tx("مرحباً بك،")} {user?.full_name || tx("كابتن")}
                </h1>
                <Badge variant="amber">{tx("حلاق محترف")}</Badge>
              </div>
              <p className="text-slate-400 text-sm mt-1">
                {getLocalizedName(shop) || 'Barber Craft'} {tx("— لوحة متابعة خدماتك وعمولاتك الخاصة")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-stretch md:self-auto justify-between md:justify-end">
            {/* Period Selector */}
            <div data-tour="period-tabs" className="flex gap-1 p-1 bg-ink-950 rounded-xl border border-ink-600">
              {periods.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setPeriod(key)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200',
                    period === key
                      ? 'bg-amber-500 text-[#ffffff] font-bold shadow-md'
                      : 'text-slate-400 hover:text-white'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={fetchBarberData}
              className="p-2 bg-ink-950 hover:bg-ink-800 border border-ink-600 rounded-xl text-slate-400 hover:text-white transition-colors"
              title={tx("تحديث البيانات")}
            >
              <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
            </button>
          </div>
        </div>

        {/* Quick Commission Rate Notice */}
        {barber?.commission_rate && (
          <div data-tour="barber-rate" className="mt-4 pt-4 border-t border-ink-600/60 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              {tx("نسبة عمولتك المعتمدة مع الصالون:")} <strong className="text-amber-400 font-bold">{barber.commission_rate}%</strong>
            </span>
            <span className="text-slate-500 hidden sm:inline">
              {tx("يتم احتساب العمولات آلياً فور تسجيل كل خدمة")}
            </span>
          </div>
        )}
      </div>

      {/* KPI Cards for the Barber */}
      <div data-tour="barber-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={tx("خدماتي المنجزة")}
          value={tx("{0} خدمة", servicesCount)}
          icon={<Scissors className="w-5 h-5" />}
          color="blue"
          loading={loading}
          subtitle={tx("خلال {0}", periods.find(p => p.key === period)?.label)}
        />
        <StatCard
          label={tx("مداخيل خدماتي")}
          value={formatTND(totalRevenue)}
          icon={<TrendingUp className="w-5 h-5" />}
          color="green"
          loading={loading}
          subtitle={tx("إجمالي قيمة الخدمات")}
        />
        <StatCard
          label={tx("عمولاتي المستحقة")}
          value={formatTND(commissionEarned)}
          icon={<DollarSign className="w-5 h-5" />}
          color="amber"
          loading={loading}
          subtitle={tx("نصيبي من الإيرادات")}
        />
        <StatCard
          label={tx("مستحقاتي المتبقية")}
          value={formatTND(outstandingCommission)}
          icon={<Wallet className="w-5 h-5" />}
          color={outstandingCommission > 0 ? 'amber' : 'green'}
          loading={loading}
          subtitle={outstandingCommission > 0 ? tx("في ذمة الصالون") : tx("خالصة تماماً")}
        />
      </div>

      {/* Quick Action Shortcuts */}
      <div data-tour="barber-shortcuts" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          to="/quick-entry"
          className="flex items-center justify-between p-4 bg-ink-900 hover:bg-amber-500/10 border border-ink-800 hover:border-amber-500/40 rounded-2xl transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400 group- transition-transform">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">{tx("تسجيل خدمة سريعة")}</h3>
              <p className="text-xs text-slate-400">{tx("سجّل قصة شعر أو لحية الآن")}</p>
            </div>
          </div>
          <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition-colors" />
        </Link>

        <Link
          to="/appointments"
          className="flex items-center justify-between p-4 bg-ink-900 hover:bg-blue-500/10 border border-ink-800 hover:border-blue-500/40 rounded-2xl transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400 group- transition-transform">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">{tx("جدول مواعيدي")}</h3>
              <p className="text-xs text-slate-400">{tx("راجع حجوزات زبائنك لليوم")}</p>
            </div>
          </div>
          <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:text-blue-400 transition-colors" />
        </Link>

        <Link
          to="/settlements"
          className="flex items-center justify-between p-4 bg-ink-900 hover:bg-emerald-500/10 border border-ink-800 hover:border-emerald-500/40 rounded-2xl transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400 group- transition-transform">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">{tx("كشف مستحقاتي")}</h3>
              <p className="text-xs text-slate-400">{tx("الاطلاع على دفعاتك ورصيدك")}</p>
            </div>
          </div>
          <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
        </Link>
      </div>

      {/* Split Section: Today's Appointments & Recent Services */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Appointments */}
        <div data-tour="barber-today" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400">
                <Calendar className="w-4 h-4" />
              </div>
              <h2 className="font-bold text-white text-base">{tx("مواعيدي لهذا اليوم")}</h2>
            </div>
            <Link to="/appointments" className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1">
              <span>{tx("عرض الكل")}</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto max-h-80">
            {todayAppointments.length === 0 ? (
              <div className="text-center py-10 px-4">
                <Calendar className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                <p className="text-slate-400 text-sm font-medium">{tx("لا توجد مواعيد مبرمجة لك اليوم")}</p>
                <p className="text-slate-500 text-xs mt-1">{tx("الزبائن الذين يحجزون أونلاين سيظهرون هنا تلقائياً")}</p>
              </div>
            ) : (
              todayAppointments.map((apt: any) => (
                <div
                  key={apt.id}
                  className="p-3.5 bg-ink-950 border border-ink-800 rounded-2xl flex items-center justify-between gap-3 hover:border-slate-700 transition-all"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold text-sm">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{apt.customer_name}</span>
                        <span className="text-xs font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md">
                          {apt.appointment_time}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                        <span>{getLocalizedName(apt.services) || tx("خدمة حلاقة")}</span>
                        {apt.customer_phone && (
                          <span className="text-slate-500 font-mono" dir="ltr">{apt.customer_phone}</span>
                        )}
                      </p>
                    </div>
                  </div>
                  <Badge variant={apt.status === 'confirmed' ? 'success' : 'amber'}>
                    {apt.status === 'confirmed' ? tx("مؤكد") : apt.status === 'completed' ? tx("تمت") : apt.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Transactions Done */}
        <div data-tour="barber-recent" className="bg-ink-900 border border-ink-800 rounded-3xl p-6 shadow-xl flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-ink-800 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <h2 className="font-bold text-white text-base">{tx("آخر خدماتي المنجزة")}</h2>
            </div>
            <Link to="/transactions" className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1">
              <span>{tx("سجل خدماتي")}</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto max-h-80">
            {recentTransactions.length === 0 ? (
              <div className="text-center py-10 px-4">
                <Scissors className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                <p className="text-slate-400 text-sm font-medium">{tx("لم يتم تسجيل خدمات بعد")}</p>
                <Link
                  to="/quick-entry"
                  className="mt-3 inline-flex items-center gap-1 text-xs text-amber-400 hover:underline font-semibold"
                >
                  {tx("+ تسجيل خدمة الآن")}
                </Link>
              </div>
            ) : (
              recentTransactions.map((txn: any) => {
                const price = txn.service_price_snapshot || txn.price || 0
                const comm = txn.commission_amount || 0
                return (
                  <div
                    key={txn.id}
                    className="p-3.5 bg-ink-950 border border-ink-800 rounded-2xl flex items-center justify-between gap-3 hover:border-slate-700 transition-all"
                  >
                    <div>
                      <h4 className="font-bold text-white text-sm">
                        {txn.service_name_snapshot || getLocalizedName(txn.services) || tx("خدمة حلاقة")}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatDateTime(txn.transaction_date)}
                      </p>
                    </div>
                    <div className="text-end">
                      <span className="text-xs text-slate-400 block">
                        {tx("السعر:")} <strong className="text-white">{formatTND(price)}</strong>
                      </span>
                      <span className="text-xs text-emerald-400 font-bold block">
                        {tx("عمولتي: +")}{formatTND(comm)}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Privacy Notice Banner */}
      <div className="p-4 bg-ink-800/50 border border-ink-600 rounded-2xl flex items-center gap-3 text-xs text-slate-400">
        <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400 flex-shrink-0">
          <AlertCircle className="w-4 h-4" />
        </div>
        <p className="leading-relaxed">
          <strong className="text-white">{tx("خصوصية الحساب:")}</strong> {tx("هذه الواجهة مخصصة لك كحلاق في الصالون. يتم عرض خدماتك وعمولاتك ومواعيدك الخاصة فقط، ولا تتم مشاركة مصاريف الصالون أو أرباح صاحب العمل أو بيانات الحلاقين الآخرين.")}
        </p>
      </div>
    </div>
  )
}
