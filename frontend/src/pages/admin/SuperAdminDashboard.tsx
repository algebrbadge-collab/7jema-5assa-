import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShieldAlert,
  Users,
  Radio,
  Activity,
  Database,
  Ban,
  ShieldCheck,
  LogOut,
  Eye,
  Search,
  Download,
  Building2,
  DollarSign,
  Calendar,
  AlertTriangle,
  LogIn,
  Scissors,
  Globe,
  RefreshCw,
  PauseCircle,
  PlayCircle,
  FileText,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { useAuth } from '../../contexts/AuthContext'
import { useLocale } from '../../contexts/LocaleContext'
import { StatCard } from '../../components/ui/StatCard'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { cn, formatTND, getLocalizedName } from '../../lib/utils'
import { tx } from '../../i18n'
import {
  useAdminOverview,
  useAdminAccounts,
  useAdminSessions,
  useAdminActivity,
  useAdminShops,
  useAdminDataExplorer,
  useBanAccount,
  useUnbanAccount,
  useForceLogoutAccount,
  useRevokeSession,
  useSuspendShop,
  useActivateShop,
} from '../../hooks/useAdmin'
import { BanModal } from './BanModal'
import { AccountDossierModal } from './AccountDossierModal'
import {
  AccountStatusBadge,
  RoleBadge,
  SessionStatusBadge,
  exportToCsv,
  formatDuration,
  formatTimestamp,
} from './adminHelpers'

export type AdminTab = 'overview' | 'accounts' | 'sessions' | 'activity' | 'data'

interface SuperAdminDashboardProps {
  initialTab?: AdminTab
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({ initialTab = 'overview' }) => {
  const navigate = useNavigate()
  const { user: currentAdmin } = useAuth()
  const { direction } = useLocale()

  const [tab, setTab] = useState<AdminTab>(initialTab)
  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const switchTab = (next: AdminTab) => {
    setTab(next)
    const routeMap: Record<AdminTab, string> = {
      overview: '/dashboard',
      accounts: '/admin/accounts',
      sessions: '/admin/sessions',
      activity: '/admin/activity',
      data: '/admin/data',
    }
    navigate(routeMap[next])
  }

  // Filters
  const [accSearch, setAccSearch] = useState('')
  const [accRole, setAccRole] = useState('all')
  const [accStatus, setAccStatus] = useState('all')
  const [accSort, setAccSort] = useState('newest')

  const [sessStatus, setSessStatus] = useState('all')
  const [sessRole, setSessRole] = useState('all')
  const [sessSearch, setSessSearch] = useState('')

  const [actCategory, setActCategory] = useState('all')
  const [actRole, setActRole] = useState('all')
  const [actSearch, setActSearch] = useState('')
  const [actDateFrom, setActDateFrom] = useState('')
  const [actDateTo, setActDateTo] = useState('')

  const [dataSubTab, setDataSubTab] = useState<'shops' | 'customers' | 'appointments' | 'transactions' | 'audit'>('shops')
  const [dataSearch, setDataSearch] = useState('')

  // Modals
  const [inspectUserId, setInspectUserId] = useState<string | null>(null)
  const [banTarget, setBanTarget] = useState<{ id: string; full_name: string; email: string; role: string } | null>(null)
  const [suspendShopTarget, setSuspendShopTarget] = useState<{ id: string; name: string } | null>(null)
  const [suspendReason, setSuspendReason] = useState('')

  // Queries
  const overviewQuery = useAdminOverview()
  const accountsQuery = useAdminAccounts({
    search: accSearch,
    role: accRole,
    status: accStatus,
    sort: accSort,
    limit: 150,
  })
  const sessionsQuery = useAdminSessions({
    status: sessStatus,
    role: sessRole,
    search: sessSearch,
    limit: 200,
  })
  const activityQuery = useAdminActivity({
    category: actCategory,
    role: actRole,
    search: actSearch,
    date_from: actDateFrom,
    date_to: actDateTo,
    limit: 200,
  })
  const shopsQuery = useAdminShops()
  const dataExplorerQuery = useAdminDataExplorer()

  // Mutations
  const banMutation = useBanAccount()
  const unbanMutation = useUnbanAccount()
  const forceLogoutMutation = useForceLogoutAccount()
  const revokeSessionMutation = useRevokeSession()
  const suspendShopMutation = useSuspendShop()
  const activateShopMutation = useActivateShop()

  const overview = overviewQuery.data
  const counts = overview?.counts || {}
  const financials = overview?.financials || {}
  const entriesExits = overview?.entries_exits || {}
  const accounts = accountsQuery.data?.rows || []
  const sessions = sessionsQuery.data?.rows || []
  const activities = activityQuery.data?.rows || []
  const shops = shopsQuery.data || []
  const explorer = dataExplorerQuery.data || {}

  const filteredDataItems = useMemo(() => {
    const q = dataSearch.trim().toLowerCase()
    const match = (fields: unknown[]) =>
      !q || fields.filter(Boolean).some((v) => String(v).toLowerCase().includes(q))

    return {
      shops: (shops || []).filter((s: any) =>
        match([s.name, s.name_ar, s.slug, s.address, s.phone, s.owner?.full_name, s.owner?.email])
      ),
      customers: (explorer.customers || []).filter((c: any) =>
        match([c.full_name, c.email, c.phone, ...(c.shops_visited || [])])
      ),
      appointments: (explorer.appointments || []).filter((a: any) =>
        match([a.customer_name, a.customer_phone, a.appointment_date, a.status, a.shops?.name, a.shops?.name_ar, a.barbers?.name_ar, a.services?.name_ar])
      ),
      transactions: (explorer.transactions || []).filter((t: any) =>
        match([t.service_name_snapshot, t.shop?.name, t.shop?.name_ar, t.barbers?.name_ar, t.payment_method, t.payment_status])
      ),
      auditLogs: (explorer.audit_logs || []).filter((a: any) =>
        match([a.table_name, a.action, a.reason, a.actor?.full_name, a.actor?.email])
      ),
    }
  }, [dataSearch, shops, explorer])

  const handleConfirmBan = (payload: { id: string; reason: string; duration_hours: number | null }) => {
    banMutation.mutate(payload, {
      onSuccess: () => {
        setBanTarget(null)
      },
    })
  }

  const handleConfirmSuspendShop = (e: React.FormEvent) => {
    e.preventDefault()
    if (!suspendShopTarget) return
    suspendShopMutation.mutate(
      { id: suspendShopTarget.id, reason: suspendReason.trim() || tx('تعليق مؤقت من إدارة المنصة') },
      {
        onSuccess: () => {
          setSuspendShopTarget(null)
          setSuspendReason('')
        },
      }
    )
  }

  const handleRefreshAll = () => {
    void overviewQuery.refetch()
    void accountsQuery.refetch()
    void sessionsQuery.refetch()
    void activityQuery.refetch()
    void shopsQuery.refetch()
    void dataExplorerQuery.refetch()
  }

  return (
    <div className="space-y-6 animate-fade-in" dir={direction}>
      {/* ── Top Command Header ─────────────────────────────────────────────── */}
      <div className="bg-ink-900 border border-amber-500/25 rounded-3xl p-5 sm:p-6 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{tx('لوحة المدير العام الشاملة — Super Admin Control')}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white">
              {tx('مراقبة الحسابات، الدخول والخروج، سلوك الزبائن والحظر الفوري')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              {tx('رؤية لحظية كاملة لجميع الصالونات، أصحابها، الحلاقين، والزبائن مع تحكم كامل بالجلسات والحظر.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{counts.online_users ?? 0} {tx('متصل الآن')}</span>
            </div>
            <button
              type="button"
              onClick={handleRefreshAll}
              className="px-3.5 py-2 rounded-xl bg-ink-800 hover:bg-ink-700 border border-ink-600 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', overviewQuery.isFetching && 'animate-spin')} />
              <span>{tx('تحديث شامل')}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 p-1 bg-ink-950 rounded-2xl border border-ink-600">
          {[
            { id: 'overview', label: tx('مركز القيادة'), icon: ShieldAlert },
            { id: 'accounts', label: `${tx('الحسابات والحظر')} (${counts.total_users ?? 0})`, icon: Users },
            { id: 'sessions', label: `${tx('الدخول والخروج')} (${counts.active_sessions ?? 0})`, icon: Radio },
            { id: 'activity', label: tx('نشاط الزبائن والسجلات'), icon: Activity },
            { id: 'data', label: `${tx('الصالونات والبيانات')} (${counts.total_shops ?? 0})`, icon: Database },
          ].map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id as AdminTab)}
                className={cn(
                  'flex-1 min-w-[140px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all',
                  active
                    ? 'bg-amber-500 text-white shadow-lg'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                )}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Schema migration notice if 007 hasn't been executed on Supabase yet */}
      {overview && overview.schema_ready === false && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-amber-300">
              {tx('تنبيه قاعدة البيانات: يرجى تطبيق الترقية 007_super_admin_monitoring_and_bans.sql')}
            </p>
            <p className="text-slate-300">
              {tx('قم بتشغيل الملف database/migrations/007_super_admin_monitoring_and_bans.sql في Supabase لتفعيل جدول نشاط الزبائن وأعمدة الحظر وتفاصيل الدخول والخروج.')}
            </p>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 1: COMMAND CENTER OVERVIEW
         ═══════════════════════════════════════════════════════════════════════ */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Primary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              label={tx('إجمالي الحسابات')}
              value={String(counts.total_users ?? 0)}
              icon={<Users className="w-5 h-5" />}
              color="blue"
              loading={overviewQuery.isLoading}
              subtitle={`${counts.owners ?? 0} ${tx('مدير صالون')} • ${counts.barbers ?? 0} ${tx('حلاق')} • ${counts.customers ?? 0} ${tx('زبون')}`}
            />
            <StatCard
              label={tx('المتصلون الآن والجلسات النشطة')}
              value={`${counts.online_users ?? 0} / ${counts.active_sessions ?? 0}`}
              icon={<Radio className="w-5 h-5" />}
              color="green"
              loading={overviewQuery.isLoading}
              subtitle={`${overview?.realtime?.clients ?? 0} ${tx('اتصال SSE مباشر')}`}
            />
            <StatCard
              label={tx('الحسابات المحظورة')}
              value={String(counts.banned_users ?? 0)}
              icon={<Ban className="w-5 h-5" />}
              color="red"
              loading={overviewQuery.isLoading}
              subtitle={`${entriesExits.blocked_banned_today ?? 0} ${tx('محاولة دخول محظورة اليوم')}`}
            />
            <StatCard
              label={tx('إجمالي إيرادات المنصة')}
              value={formatTND(financials.total_revenue ?? 0)}
              icon={<DollarSign className="w-5 h-5" />}
              color="amber"
              loading={overviewQuery.isLoading}
              subtitle={`${counts.total_transactions ?? 0} ${tx('معاملة')} • ${counts.active_shops ?? 0} ${tx('صالون نشط')}`}
            />
          </div>

          {/* Secondary KPIs (Entries / Exits / Bookings / Security) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              label={tx('عمليات الدخول اليوم')}
              value={String(entriesExits.logins_today ?? 0)}
              icon={<LogIn className="w-5 h-5" />}
              color="green"
              loading={overviewQuery.isLoading}
              subtitle={`${entriesExits.entries_7d ?? 0} ${tx('دخول خلال 7 أيام')}`}
            />
            <StatCard
              label={tx('عمليات الخروج اليوم')}
              value={String(entriesExits.logouts_today ?? 0)}
              icon={<LogOut className="w-5 h-5" />}
              color="gray"
              loading={overviewQuery.isLoading}
              subtitle={`${entriesExits.exits_7d ?? 0} ${tx('خروج خلال 7 أيام')}`}
            />
            <StatCard
              label={tx('إجمالي الحجوزات بالمنصة')}
              value={String(counts.total_appointments ?? 0)}
              icon={<Calendar className="w-5 h-5" />}
              color="purple"
              loading={overviewQuery.isLoading}
              subtitle={`${counts.today_appointments ?? 0} ${tx('حجز اليوم')}`}
            />
            <StatCard
              label={tx('محاولات دخول فاشلة اليوم')}
              value={String(entriesExits.failed_logins_today ?? 0)}
              icon={<AlertTriangle className="w-5 h-5" />}
              color="red"
              loading={overviewQuery.isLoading}
              subtitle={`${counts.suspended_shops ?? 0} ${tx('صالون معلّق')}`}
            />
          </div>

          {/* 7-Day Platform Activity Chart */}
          <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-6 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-white font-bold text-sm sm:text-base">{tx('منحنى الدخول والخروج وحركة الزبائن (آخر 7 أيام)')}</h3>
                <p className="text-slate-400 text-xs">{tx('مراقبة يومية لحالات الدخول، الخروج، الحجوزات، والمعاملات المالية')}</p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overview?.timeline_7d || []}>
                  <defs>
                    <linearGradient id="gradLogins" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradBookings" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradTx" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area type="monotone" dataKey="logins" name={tx('دخول')} stroke="#10b981" fill="url(#gradLogins)" strokeWidth={2} />
                  <Area type="monotone" dataKey="logouts" name={tx('خروج')} stroke="#f43f5e" fill="none" strokeWidth={2} />
                  <Area type="monotone" dataKey="bookings" name={tx('حجوزات')} stroke="#f59e0b" fill="url(#gradBookings)" strokeWidth={2} />
                  <Area type="monotone" dataKey="transactions" name={tx('معاملات')} stroke="#3b82f6" fill="url(#gradTx)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Live Active Sessions + Recent Activity Feed */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Active Sessions */}
            <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-5 shadow-xl">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-ink-600">
                <div>
                  <h3 className="text-white font-bold text-sm sm:text-base">{tx('المتواجدون حالياً في المنصة')}</h3>
                  <p className="text-slate-400 text-xs">{tx('جلسات مفتوحة مع مكان التواجد ووقت الدخول')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab('sessions')}
                  className="text-xs text-amber-400 hover:text-amber-300 font-bold"
                >
                  {tx('عرض الكل ←')}
                </button>
              </div>

              <div className="space-y-2.5 max-h-96 overflow-y-auto pe-1">
                {(overview?.live_sessions || []).length === 0 ? (
                  <p className="text-center text-slate-500 py-10 text-xs">{tx('لا توجد جلسات نشطة حالياً')}</p>
                ) : (
                  (overview?.live_sessions || []).map((s: any) => (
                    <div key={s.id} className="p-3 rounded-2xl bg-ink-900 border border-ink-600 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white text-xs truncate">{s.user?.full_name || s.user_id}</span>
                          {s.user?.role && <RoleBadge role={s.user.role} />}
                          <SessionStatusBadge status={s.status} />
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span dir="ltr" className="font-mono">{s.ip_address || '—'}</span>
                          <span>• {s.parsed_device?.browser} / {s.parsed_device?.os}</span>
                          {s.current_path && (
                            <span className="text-amber-300 font-mono" dir="ltr">{s.current_path}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {s.user && (
                          <button
                            type="button"
                            onClick={() => setInspectUserId(s.user.id)}
                            className="p-2 rounded-xl bg-ink-800 hover:bg-ink-700 border border-ink-600 text-slate-200"
                            title={tx('فحص الحساب')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {s.user && s.user.id !== currentAdmin?.id && (
                          <button
                            type="button"
                            onClick={() => setBanTarget(s.user)}
                            className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400"
                            title={tx('حظر فوري')}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Live Activity Feed */}
            <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-5 shadow-xl">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-ink-600">
                <div>
                  <h3 className="text-white font-bold text-sm sm:text-base">{tx('آخر تحركات الزبائن والمستخدمين')}</h3>
                  <p className="text-slate-400 text-xs">{tx('بث مباشر لعمليات الدخول، الخروج، الحجوزات، والمعاملات')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab('activity')}
                  className="text-xs text-amber-400 hover:text-amber-300 font-bold"
                >
                  {tx('السجل الكامل ←')}
                </button>
              </div>

              <div className="space-y-2.5 max-h-96 overflow-y-auto pe-1">
                {(overview?.recent_activity || []).length === 0 ? (
                  <p className="text-center text-slate-500 py-10 text-xs">{tx('لا توجد أحداث مسجلة بعد')}</p>
                ) : (
                  (overview?.recent_activity || []).map((evt: any) => (
                    <div key={evt.id} className="p-3 rounded-2xl bg-ink-900 border border-ink-600 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={evt.category === 'moderation' || evt.category === 'security' ? 'danger' : evt.category === 'auth' ? 'amber' : 'info'}>
                            {evt.event_type}
                          </Badge>
                          {evt.user && (
                            <button
                              type="button"
                              onClick={() => setInspectUserId(evt.user.id)}
                              className="text-xs font-bold text-amber-300 hover:underline truncate"
                            >
                              {evt.user.full_name}
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-200">{evt.summary || evt.event_type}</p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {evt.shop && <span>{getLocalizedName(evt.shop)}</span>}
                          {evt.path && <span className="font-mono" dir="ltr">{evt.path}</span>}
                          {evt.ip_address && evt.ip_address !== 'unknown' && (
                            <span className="font-mono" dir="ltr">{evt.ip_address}</span>
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap" dir="ltr">
                        {formatTimestamp(evt.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 2: ALL ACCOUNTS & BAN CONTROL
         ═══════════════════════════════════════════════════════════════════════ */}
      {tab === 'accounts' && (
        <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-white font-bold text-base sm:text-lg">{tx('إدارة جميع الحسابات والحظر الفوري')}</h2>
              <p className="text-xs text-slate-400">{tx('ابحث عن أي زبون أو حلاق أو صاحب صالون، افحص كل بياناته، أو احظره فوراً')}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'ajjem-accounts.csv',
                  ['ID', 'Name', 'Email', 'Phone', 'Role', 'Status', 'Ban Reason', 'Last Enter', 'Last Exit', 'Last Seen', 'IP', 'Activity', 'Total TND'],
                  accounts.map((u: any) => [
                    u.id,
                    u.full_name,
                    u.email,
                    u.phone,
                    u.role,
                    u.is_banned ? 'BANNED' : u.is_online ? 'ONLINE' : 'ACTIVE',
                    u.ban_reason || '',
                    u.last_enter_at || '',
                    u.last_exit_at || '',
                    u.last_seen_at || '',
                    u.last_ip || '',
                    u.activity_count,
                    u.monetary_total,
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl bg-ink-900 hover:bg-ink-700 border border-ink-600 text-amber-300 text-xs font-bold flex items-center gap-1.5 self-start"
            >
              <Download className="w-4 h-4" />
              <span>{tx('تصدير CSV')}</span>
            </button>
          </div>

          {/* Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={accSearch}
                onChange={(e) => setAccSearch(e.target.value)}
                placeholder={tx('ابحث بالاسم، البريد، الهاتف، الصالون أو IP...')}
                className="w-full bg-ink-950 border border-ink-600 rounded-xl ps-9 pe-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <select
              value={accRole}
              onChange={(e) => setAccRole(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="all">{tx('كل الأدوار')}</option>
              <option value="customer">{tx('الزبائن')}</option>
              <option value="owner">{tx('أصحاب الصالونات')}</option>
              <option value="barber">{tx('الحلاقون')}</option>
              <option value="admin">{tx('المدراء العامون')}</option>
            </select>

            <select
              value={accStatus}
              onChange={(e) => setAccStatus(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="all">{tx('كل الحالات')}</option>
              <option value="online">{tx('متصل الآن')}</option>
              <option value="active">{tx('نشط')}</option>
              <option value="banned">{tx('محظور')}</option>
              <option value="unverified">{tx('غير مفعّل')}</option>
            </select>

            <select
              value={accSort}
              onChange={(e) => setAccSort(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="newest">{tx('الأحدث تسجيلاً')}</option>
              <option value="last_seen">{tx('آخر ظهور')}</option>
              <option value="last_login">{tx('آخر دخول')}</option>
              <option value="most_active">{tx('الأكثر نشاطاً')}</option>
            </select>
          </div>

          {/* Accounts Table (Desktop) */}
          <div className="hidden lg:block overflow-x-auto rounded-2xl border border-ink-600">
            <table className="w-full text-xs">
              <thead className="bg-ink-900 border-b border-ink-600 text-slate-400">
                <tr>
                  <th className="py-3 px-3 text-start">{tx('الحساب')}</th>
                  <th className="py-3 px-3 text-start">{tx('الدور والحالة')}</th>
                  <th className="py-3 px-3 text-start">{tx('الصالون')}</th>
                  <th className="py-3 px-3 text-start">{tx('آخر دخول / خروج')}</th>
                  <th className="py-3 px-3 text-start">{tx('الجهاز و IP')}</th>
                  <th className="py-3 px-3 text-start">{tx('النشاط والمبلغ')}</th>
                  <th className="py-3 px-3 text-end">{tx('إجراءات المدير العام')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-600/50">
                {accountsQuery.isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">{tx('جاري تحميل الحسابات...')}</td>
                  </tr>
                ) : accounts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">{tx('لا توجد حسابات مطابقة للبحث')}</td>
                  </tr>
                ) : (
                  accounts.map((u: any) => {
                    const isSelf = u.id === currentAdmin?.id
                    return (
                      <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-3">
                          <div className="space-y-0.5">
                            <button
                              type="button"
                              onClick={() => setInspectUserId(u.id)}
                              className="font-bold text-white hover:text-amber-300 text-start block"
                            >
                              {u.full_name}
                            </button>
                            <p className="text-slate-400 font-mono text-[11px]" dir="ltr">{u.email}</p>
                            {u.phone && <p className="text-slate-500 font-mono text-[11px]" dir="ltr">{u.phone}</p>}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col items-start gap-1">
                            <RoleBadge role={u.role} />
                            <AccountStatusBadge user={u} />
                            {u.is_banned && u.ban_reason && (
                              <span className="text-[10px] text-rose-300 max-w-[160px] truncate" title={u.ban_reason}>
                                {u.ban_reason}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          {u.shop ? getLocalizedName(u.shop) : '—'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-0.5 text-[11px]">
                            <p className="text-emerald-400 font-mono" dir="ltr">IN: {formatTimestamp(u.last_enter_at)}</p>
                            <p className="text-rose-300 font-mono" dir="ltr">OUT: {formatTimestamp(u.last_exit_at)}</p>
                            <p className="text-slate-500 font-mono" dir="ltr">SEEN: {formatTimestamp(u.last_seen_at)}</p>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-0.5 text-[11px] text-slate-300">
                            <p className="font-mono" dir="ltr">{u.last_ip || '—'}</p>
                            <p className="text-slate-500">
                              {u.parsed_device?.browser} / {u.parsed_device?.os}
                            </p>
                            {u.current_path && (
                              <p className="text-amber-400 font-mono truncate max-w-[130px]" dir="ltr">{u.current_path}</p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="space-y-0.5">
                            <p className="text-white font-bold">{u.activity_count} {tx('عملية')} • {u.total_sessions_count} {tx('جلسة')}</p>
                            <p className="text-emerald-400 font-bold">{formatTND(u.monetary_total || 0)}</p>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectUserId(u.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-ink-900 hover:bg-ink-700 border border-ink-600 text-slate-200 font-bold flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{tx('فحص')}</span>
                            </button>

                            {!isSelf && (
                              <>
                                {u.is_banned ? (
                                  <button
                                    type="button"
                                    onClick={() => unbanMutation.mutate(u.id)}
                                    disabled={unbanMutation.isPending}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>{tx('رفع الحظر')}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setBanTarget(u)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>{tx('حظر')}</span>
                                  </button>
                                )}

                                {u.active_sessions_count > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => forceLogoutMutation.mutate(u.id)}
                                    disabled={forceLogoutMutation.isPending}
                                    className="p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300"
                                    title={tx('طرد من جميع الجلسات')}
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Accounts Cards (Mobile / Tablet) */}
          <div className="lg:hidden space-y-3">
            {accounts.map((u: any) => {
              const isSelf = u.id === currentAdmin?.id
              return (
                <div key={u.id} className="p-4 rounded-2xl bg-ink-900 border border-ink-600 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white text-sm">{u.full_name}</p>
                      <p className="text-slate-400 font-mono text-[11px]" dir="ltr">{u.email}</p>
                      {u.phone && <p className="text-slate-500 font-mono text-[11px]" dir="ltr">{u.phone}</p>}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <RoleBadge role={u.role} />
                      <AccountStatusBadge user={u} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-ink-950 p-2.5 rounded-xl">
                    <div>
                      <span className="text-slate-500 block">{tx('آخر دخول')}</span>
                      <span className="text-emerald-400 font-mono" dir="ltr">{formatTimestamp(u.last_enter_at)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{tx('آخر خروج')}</span>
                      <span className="text-rose-300 font-mono" dir="ltr">{formatTimestamp(u.last_exit_at)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectUserId(u.id)}
                      className="flex-1 py-2 px-3 rounded-xl bg-ink-800 border border-ink-600 text-white font-bold flex items-center justify-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tx('فحص كامل')}</span>
                    </button>
                    {!isSelf && (
                      u.is_banned ? (
                        <button
                          type="button"
                          onClick={() => unbanMutation.mutate(u.id)}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-1"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{tx('رفع الحظر')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBanTarget(u)}
                          className="flex-1 py-2 px-3 rounded-xl bg-rose-600 text-white font-bold flex items-center justify-center gap-1"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{tx('حظر')}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 3: ENTER / EXIT & LIVE SESSIONS MONITOR
         ═══════════════════════════════════════════════════════════════════════ */}
      {tab === 'sessions' && (
        <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-white font-bold text-base sm:text-lg">{tx('سجل الدخول والخروج والجلسات المباشرة')}</h2>
              <p className="text-xs text-slate-400">{tx('توقيت الدخول الدقيق، آخر نشاط، وقت الخروج، مدة الجلسة، الجهاز والصفحة الحالية')}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'ajjem-sessions.csv',
                  ['Session ID', 'User', 'Email', 'Role', 'Status', 'Entered At', 'Last Active', 'Exited At', 'Duration (s)', 'IP', 'Browser', 'OS', 'Current Path', 'Exit Reason'],
                  sessions.map((s: any) => [
                    s.id,
                    s.user?.full_name || '',
                    s.user?.email || '',
                    s.user?.role || '',
                    s.status,
                    s.entered_at,
                    s.last_active_at,
                    s.exited_at || '',
                    s.duration_seconds,
                    s.ip_address || '',
                    s.parsed_device?.browser || '',
                    s.parsed_device?.os || '',
                    s.current_path || '',
                    s.revoke_reason || '',
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl bg-ink-900 hover:bg-ink-700 border border-ink-600 text-amber-300 text-xs font-bold flex items-center gap-1.5 self-start"
            >
              <Download className="w-4 h-4" />
              <span>{tx('تصدير CSV')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={sessSearch}
                onChange={(e) => setSessSearch(e.target.value)}
                placeholder={tx('بحث بالمستخدم، IP، المتصفح أو الصفحة...')}
                className="w-full bg-ink-950 border border-ink-600 rounded-xl ps-9 pe-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <select
              value={sessStatus}
              onChange={(e) => setSessStatus(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="all">{tx('كل الجلسات (دخول وخروج)')}</option>
              <option value="online">{tx('متصل الآن فقط')}</option>
              <option value="active">{tx('الجلسات المفتوحة')}</option>
              <option value="closed">{tx('الجلسات المنتهية / الخروج')}</option>
            </select>

            <select
              value={sessRole}
              onChange={(e) => setSessRole(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="all">{tx('كل الأدوار')}</option>
              <option value="customer">{tx('الزبائن')}</option>
              <option value="owner">{tx('أصحاب الصالونات')}</option>
              <option value="barber">{tx('الحلاقون')}</option>
              <option value="admin">{tx('المدراء العامون')}</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-ink-600">
            <table className="w-full text-xs">
              <thead className="bg-ink-900 border-b border-ink-600 text-slate-400">
                <tr>
                  <th className="py-3 px-3 text-start">{tx('المستخدم')}</th>
                  <th className="py-3 px-3 text-start">{tx('الحالة')}</th>
                  <th className="py-3 px-3 text-start">{tx('وقت الدخول')}</th>
                  <th className="py-3 px-3 text-start">{tx('آخر نشاط')}</th>
                  <th className="py-3 px-3 text-start">{tx('وقت الخروج / السبب')}</th>
                  <th className="py-3 px-3 text-start">{tx('المدة')}</th>
                  <th className="py-3 px-3 text-start">{tx('الجهاز، IP والمسار')}</th>
                  <th className="py-3 px-3 text-end">{tx('إجراء')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-600/50">
                {sessionsQuery.isLoading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">{tx('جاري تحميل الجلسات...')}</td>
                  </tr>
                ) : sessions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">{tx('لا توجد جلسات مطابقة')}</td>
                  </tr>
                ) : (
                  sessions.map((s: any) => (
                    <tr key={s.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-3">
                        {s.user ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => setInspectUserId(s.user.id)}
                              className="font-bold text-white hover:text-amber-300 text-start block"
                            >
                              {s.user.full_name}
                            </button>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <RoleBadge role={s.user.role} />
                              <span className="text-[11px] text-slate-500 font-mono" dir="ltr">{s.user.email}</span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500 font-mono">{s.user_id}</span>
                        )}
                      </td>
                      <td className="py-3 px-3"><SessionStatusBadge status={s.status} /></td>
                      <td className="py-3 px-3 font-mono text-[11px] text-emerald-400" dir="ltr">{formatTimestamp(s.entered_at)}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-blue-300" dir="ltr">{formatTimestamp(s.last_active_at)}</td>
                      <td className="py-3 px-3">
                        <div className="text-[11px]">
                          <span className="font-mono text-rose-300 block" dir="ltr">
                            {s.exited_at ? formatTimestamp(s.exited_at) : '—'}
                          </span>
                          {s.revoke_reason && <span className="text-amber-400">{s.revoke_reason}</span>}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-200 font-bold">{formatDuration(s.duration_seconds)}</td>
                      <td className="py-3 px-3">
                        <div className="text-[11px] space-y-0.5">
                          <p className="text-slate-200">{s.parsed_device?.browser} / {s.parsed_device?.os} ({s.parsed_device?.device})</p>
                          <p className="text-slate-400 font-mono" dir="ltr">{s.ip_address || '—'}</p>
                          {s.current_path && <p className="text-amber-400 font-mono" dir="ltr">{s.current_path}</p>}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-end">
                        <div className="flex items-center justify-end gap-1.5">
                          {(s.status === 'ONLINE' || s.status === 'ACTIVE') && s.user?.id !== currentAdmin?.id && (
                            <button
                              type="button"
                              onClick={() => revokeSessionMutation.mutate(s.id)}
                              disabled={revokeSessionMutation.isPending}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold"
                            >
                              {tx('إنهاء')}
                            </button>
                          )}
                          {s.user && s.user.id !== currentAdmin?.id && !s.user.is_banned && (
                            <button
                              type="button"
                              onClick={() => setBanTarget(s.user)}
                              className="p-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white transition"
                              title={tx('حظر الحساب')}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 4: CUSTOMER BEHAVIOR & UNIFIED ACTIVITY LOGS
         ═══════════════════════════════════════════════════════════════════════ */}
      {tab === 'activity' && (
        <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-white font-bold text-base sm:text-lg">{tx('سجل تحركات الزبائن والمستخدمين الكامل')}</h2>
              <p className="text-xs text-slate-400">{tx('كل دخول، خروج، زيارة صفحة، حجز، إلغاء، معاملة مالية أو محاولة أمنية')}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportToCsv(
                  'ajjem-activity-logs.csv',
                  ['Time', 'Event', 'Category', 'User', 'Email', 'Role', 'Shop', 'Summary', 'Path', 'IP', 'Details'],
                  activities.map((a: any) => [
                    a.created_at,
                    a.event_type,
                    a.category,
                    a.user?.full_name || 'Guest',
                    a.user?.email || '',
                    a.user?.role || 'guest',
                    a.shop ? getLocalizedName(a.shop) : '',
                    a.summary || '',
                    a.path || '',
                    a.ip_address || '',
                    JSON.stringify(a.details || {}),
                  ])
                )
              }
              className="px-3.5 py-2 rounded-xl bg-ink-900 hover:bg-ink-700 border border-ink-600 text-amber-300 text-xs font-bold flex items-center gap-1.5 self-start"
            >
              <Download className="w-4 h-4" />
              <span>{tx('تصدير CSV')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={actSearch}
                onChange={(e) => setActSearch(e.target.value)}
                placeholder={tx('بحث في السجلات (الاسم، الحدث، المسار، IP...)')}
                className="w-full bg-ink-950 border border-ink-600 rounded-xl ps-9 pe-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <select
              value={actCategory}
              onChange={(e) => setActCategory(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="all">{tx('كل التصنيفات')}</option>
              <option value="auth">{tx('الدخول والخروج')}</option>
              <option value="navigation">{tx('تصفح الصفحات')}</option>
              <option value="booking">{tx('الحجوزات والمواعيد')}</option>
              <option value="finance">{tx('المالية والمعاملات')}</option>
              <option value="shop">{tx('إدارة الصالون')}</option>
              <option value="security">{tx('التنبيهات الأمنية')}</option>
              <option value="moderation">{tx('الحظر والإشراف')}</option>
            </select>

            <select
              value={actRole}
              onChange={(e) => setActRole(e.target.value)}
              className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="all">{tx('كل الأدوار')}</option>
              <option value="customer">{tx('الزبائن')}</option>
              <option value="owner">{tx('أصحاب الصالونات')}</option>
              <option value="barber">{tx('الحلاقون')}</option>
              <option value="admin">{tx('المدراء العامون')}</option>
            </select>

            <div className="flex gap-1.5">
              <input
                type="date"
                value={actDateFrom}
                onChange={(e) => setActDateFrom(e.target.value)}
                className="w-1/2 bg-ink-950 border border-ink-600 rounded-xl px-2 py-2 text-[11px] text-white"
              />
              <input
                type="date"
                value={actDateTo}
                onChange={(e) => setActDateTo(e.target.value)}
                className="w-1/2 bg-ink-950 border border-ink-600 rounded-xl px-2 py-2 text-[11px] text-white"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pe-1">
            {activityQuery.isLoading ? (
              <p className="text-center text-slate-400 py-12 text-xs">{tx('جاري تحميل السجلات...')}</p>
            ) : activities.length === 0 ? (
              <p className="text-center text-slate-500 py-12 text-xs">{tx('لا توجد أحداث مطابقة')}</p>
            ) : (
              activities.map((evt: any) => (
                <div
                  key={evt.id}
                  className="p-3.5 rounded-2xl bg-ink-900 border border-ink-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          evt.category === 'moderation' || evt.category === 'security'
                            ? 'danger'
                            : evt.category === 'auth'
                            ? 'amber'
                            : evt.category === 'booking'
                            ? 'blue'
                            : evt.category === 'finance'
                            ? 'success'
                            : 'gray'
                        }
                      >
                        {evt.event_type}
                      </Badge>
                      {evt.user ? (
                        <button
                          type="button"
                          onClick={() => setInspectUserId(evt.user.id)}
                          className="font-bold text-white hover:text-amber-300 flex items-center gap-1.5"
                        >
                          <span>{evt.user.full_name}</span>
                          <RoleBadge role={evt.user.role} />
                        </button>
                      ) : (
                        <Badge variant="neutral">{tx('زائر / ضيف')}</Badge>
                      )}
                      {evt.shop && (
                        <span className="text-slate-400 text-[11px]">• {getLocalizedName(evt.shop)}</span>
                      )}
                    </div>

                    <p className="text-slate-200 font-medium">{evt.summary || evt.event_type}</p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      {evt.path && <span className="font-mono text-amber-300" dir="ltr">{evt.path}</span>}
                      {evt.ip_address && evt.ip_address !== 'unknown' && (
                        <span className="font-mono flex items-center gap-1" dir="ltr">
                          <Globe className="w-3 h-3" /> {evt.ip_address}
                        </span>
                      )}
                      {evt.parsed_device?.browser && evt.parsed_device.browser !== 'Unknown' && (
                        <span>{evt.parsed_device.browser} / {evt.parsed_device.os}</span>
                      )}
                    </div>

                    {evt.details && Object.keys(evt.details).length > 0 && (
                      <pre className="mt-1 p-2 rounded-lg bg-ink-950 border border-ink-600/60 text-[10px] text-slate-400 font-mono overflow-x-auto max-w-2xl" dir="ltr">
                        {JSON.stringify(evt.details)}
                      </pre>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0">
                    <span className="text-[11px] text-slate-400 font-mono" dir="ltr">
                      {formatTimestamp(evt.created_at)}
                    </span>
                    {evt.user && evt.user.id !== currentAdmin?.id && !evt.user.is_banned && (
                      <button
                        type="button"
                        onClick={() => setBanTarget(evt.user)}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-600 border border-rose-500/30 text-rose-300 hover:text-white font-bold transition text-[11px] flex items-center gap-1"
                      >
                        <Ban className="w-3 h-3" />
                        <span>{tx('حظر')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          TAB 5: SHOPS & COMPLETE PLATFORM DATA EXPLORER
         ═══════════════════════════════════════════════════════════════════════ */}
      {tab === 'data' && (
        <div className="bg-ink-800 border border-ink-600 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-white font-bold text-base sm:text-lg">{tx('استعراض كل بيانات المنصة والصالونات')}</h2>
              <p className="text-xs text-slate-400">{tx('الصالونات، دليل الزبائن وسلوكهم، المواعيد، المعاملات المالية، وسجل التدقيق')}</p>
            </div>
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dataSearch}
                onChange={(e) => setDataSearch(e.target.value)}
                placeholder={tx('بحث في البيانات...')}
                className="w-full bg-ink-950 border border-ink-600 rounded-xl ps-9 pe-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 p-1 bg-ink-950 rounded-2xl border border-ink-600">
            {[
              { id: 'shops', label: `${tx('الصالونات')} (${filteredDataItems.shops.length})`, icon: Building2 },
              { id: 'customers', label: `${tx('تحليل الزبائن')} (${filteredDataItems.customers.length})`, icon: Users },
              { id: 'appointments', label: `${tx('كل المواعيد')} (${filteredDataItems.appointments.length})`, icon: Calendar },
              { id: 'transactions', label: `${tx('كل المعاملات')} (${filteredDataItems.transactions.length})`, icon: Scissors },
              { id: 'audit', label: `${tx('سجل التدقيق المالي')} (${filteredDataItems.auditLogs.length})`, icon: FileText },
            ].map((st) => {
              const Icon = st.icon
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setDataSubTab(st.id as any)}
                  className={cn(
                    'flex-1 min-w-[130px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all',
                    dataSubTab === st.id ? 'bg-amber-500 text-white' : 'text-slate-400 hover:text-white'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{st.label}</span>
                </button>
              )
            })}
          </div>

          {/* 5.1 SHOPS */}
          {dataSubTab === 'shops' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredDataItems.shops.map((s: any) => (
                <div key={s.id} className="p-4 rounded-2xl bg-ink-900 border border-ink-600 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-white text-sm">{getLocalizedName(s)}</h3>
                        <Badge variant={s.is_active ? 'success' : 'danger'}>
                          {s.is_active ? tx('نشط') : tx('معلّق')}
                        </Badge>
                      </div>
                      <p className="text-slate-400 text-[11px] font-mono" dir="ltr">/{s.slug}</p>
                      {s.address && <p className="text-slate-400 text-[11px] mt-0.5">{s.address}</p>}
                    </div>

                    {s.is_active ? (
                      <button
                        type="button"
                        onClick={() => setSuspendShopTarget({ id: s.id, name: getLocalizedName(s) })}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-600 border border-rose-500/30 text-rose-300 hover:text-white font-bold flex items-center gap-1 transition"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>{tx('تعليق الصالون')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => activateShopMutation.mutate(s.id)}
                        disabled={activateShopMutation.isPending}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1 transition"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>{tx('تفعيل الصالون')}</span>
                      </button>
                    )}
                  </div>

                  {s.owner && (
                    <div className="p-2.5 rounded-xl bg-ink-950 border border-ink-600 flex items-center justify-between">
                      <div>
                        <span className="text-slate-400">{tx('المالك')}: </span>
                        <button
                          type="button"
                          onClick={() => setInspectUserId(s.owner.id)}
                          className="text-amber-300 font-bold hover:underline"
                        >
                          {s.owner.full_name}
                        </button>
                        <span className="text-slate-500 ms-2 font-mono" dir="ltr">{s.owner.email}</span>
                      </div>
                      {s.owner.is_banned && <Badge variant="danger">{tx('مالك محظور')}</Badge>}
                    </div>
                  )}

                  <div className="grid grid-cols-4 gap-2 text-center bg-ink-950 p-2.5 rounded-xl">
                    <div>
                      <span className="text-slate-500 block text-[10px]">{tx('الحلاقون')}</span>
                      <span className="text-white font-bold">{s.barbers_count}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">{tx('الحجوزات')}</span>
                      <span className="text-blue-300 font-bold">{s.appointments_count}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">{tx('الإيرادات')}</span>
                      <span className="text-emerald-400 font-bold">{formatTND(s.total_revenue || 0)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">{tx('المصاريف')}</span>
                      <span className="text-rose-300 font-bold">{formatTND(s.total_expenses || 0)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 5.2 CUSTOMERS INTELLIGENCE */}
          {dataSubTab === 'customers' && (
            <div className="overflow-x-auto rounded-2xl border border-ink-600">
              <table className="w-full text-xs">
                <thead className="bg-ink-900 border-b border-ink-600 text-slate-400">
                  <tr>
                    <th className="py-3 px-3 text-start">{tx('الزبون')}</th>
                    <th className="py-3 px-3 text-start">{tx('النوع والحالة')}</th>
                    <th className="py-3 px-3 text-start">{tx('الحجوزات (مكتمل / ملغي)')}</th>
                    <th className="py-3 px-3 text-start">{tx('إجمالي الإنفاق')}</th>
                    <th className="py-3 px-3 text-start">{tx('الصالونات التي زارها')}</th>
                    <th className="py-3 px-3 text-start">{tx('آخر نشاط / حجز')}</th>
                    <th className="py-3 px-3 text-end">{tx('تحكم')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-600/50">
                  {filteredDataItems.customers.map((c: any) => (
                    <tr key={c.key} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3">
                        <p className="font-bold text-white">{c.full_name}</p>
                        {c.email && <p className="text-slate-400 font-mono text-[11px]" dir="ltr">{c.email}</p>}
                        {c.phone && <p className="text-slate-500 font-mono text-[11px]" dir="ltr">{c.phone}</p>}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={c.is_registered ? 'info' : 'gray'}>
                            {c.is_registered ? tx('حساب مسجل') : tx('حجز كضيف')}
                          </Badge>
                          {c.is_banned && <Badge variant="danger">{tx('محظور')}</Badge>}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-white">{c.bookings_count}</span>{' '}
                        <span className="text-emerald-400">({c.completed_count} ✓</span>{' '}
                        <span className="text-rose-400">/ {c.cancelled_count} ✕)</span>
                      </td>
                      <td className="py-3 px-3 font-bold text-emerald-400">{formatTND(c.total_spent || 0)}</td>
                      <td className="py-3 px-3 text-slate-300">
                        {(c.shops_visited || []).length > 0 ? c.shops_visited.join('، ') : '—'}
                      </td>
                      <td className="py-3 px-3 text-[11px] font-mono text-slate-400" dir="ltr">
                        {formatTimestamp(c.last_seen_at || c.last_booking_at)}
                      </td>
                      <td className="py-3 px-3 text-end">
                        {c.user_id && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectUserId(c.user_id)}
                              className="px-2.5 py-1 rounded-lg bg-ink-900 border border-ink-600 text-white font-bold"
                            >
                              {tx('فحص')}
                            </button>
                            {c.is_banned ? (
                              <button
                                type="button"
                                onClick={() => unbanMutation.mutate(c.user_id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                              >
                                {tx('رفع الحظر')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setBanTarget({ id: c.user_id, full_name: c.full_name, email: c.email, role: 'customer' })}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                {tx('حظر')}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 5.3 APPOINTMENTS */}
          {dataSubTab === 'appointments' && (
            <div className="overflow-x-auto rounded-2xl border border-ink-600">
              <table className="w-full text-xs">
                <thead className="bg-ink-900 border-b border-ink-600 text-slate-400">
                  <tr>
                    <th className="py-3 px-3 text-start">{tx('الزبون')}</th>
                    <th className="py-3 px-3 text-start">{tx('الصالون والحلاق')}</th>
                    <th className="py-3 px-3 text-start">{tx('الخدمة والسعر')}</th>
                    <th className="py-3 px-3 text-start">{tx('الموعد')}</th>
                    <th className="py-3 px-3 text-start">{tx('الحالة')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-600/50">
                  {filteredDataItems.appointments.map((a: any) => (
                    <tr key={a.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3">
                        <p className="font-bold text-white">{a.customer_name}</p>
                        <p className="text-slate-400 font-mono text-[11px]" dir="ltr">{a.customer_phone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-slate-200">{a.shop ? getLocalizedName(a.shop) : '—'}</p>
                        <p className="text-slate-400 text-[11px]">{a.barbers ? getLocalizedName(a.barbers) : '—'}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-white">{a.services ? getLocalizedName(a.services) : '—'}</p>
                        <p className="text-emerald-400 font-bold">{formatTND(Number(a.total_price || 0))}</p>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-amber-300" dir="ltr">
                        {a.appointment_date} {a.appointment_time}
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'amber'}>
                          {a.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 5.4 TRANSACTIONS */}
          {dataSubTab === 'transactions' && (
            <div className="overflow-x-auto rounded-2xl border border-ink-600">
              <table className="w-full text-xs">
                <thead className="bg-ink-900 border-b border-ink-600 text-slate-400">
                  <tr>
                    <th className="py-3 px-3 text-start">{tx('الخدمة')}</th>
                    <th className="py-3 px-3 text-start">{tx('الصالون والحلاق')}</th>
                    <th className="py-3 px-3 text-start">{tx('المبلغ والعمولة')}</th>
                    <th className="py-3 px-3 text-start">{tx('الدفع')}</th>
                    <th className="py-3 px-3 text-start">{tx('التاريخ')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-600/50">
                  {filteredDataItems.transactions.map((t: any) => (
                    <tr key={t.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3 font-bold text-white">
                        {t.service_name_snapshot}
                        {t.is_void && <Badge variant="danger" className="ms-2">{tx('ملغاة')}</Badge>}
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-slate-200">{t.shop ? getLocalizedName(t.shop) : '—'}</p>
                        <p className="text-slate-400 text-[11px]">{t.barbers ? getLocalizedName(t.barbers) : '—'}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-emerald-400 font-bold">{formatTND(Number(t.service_price_snapshot || 0))}</p>
                        <p className="text-slate-400 text-[11px]">{tx('حصة الصالون')}: {formatTND(Number(t.shop_share || 0))}</p>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={t.payment_status === 'paid' ? 'success' : 'warning'}>{t.payment_status}</Badge>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-400" dir="ltr">
                        {formatTimestamp(t.transaction_date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 5.5 AUDIT LOG */}
          {dataSubTab === 'audit' && (
            <div className="space-y-2 max-h-[520px] overflow-y-auto pe-1">
              {filteredDataItems.auditLogs.map((a: any) => (
                <div key={a.id} className="p-3 rounded-2xl bg-ink-900 border border-ink-600 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={a.action === 'VOID' || a.action === 'DELETE' ? 'danger' : 'info'}>
                        {a.action}
                      </Badge>
                      <span className="font-bold text-white">{a.table_name}</span>
                      <span className="text-slate-400">• {a.actor ? a.actor.full_name : a.performed_by}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono" dir="ltr">{formatTimestamp(a.created_at)}</span>
                  </div>
                  {a.reason && <p className="text-amber-300">{tx('السبب')}: {a.reason}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      <AccountDossierModal
        userId={inspectUserId}
        currentAdminId={currentAdmin?.id}
        onClose={() => setInspectUserId(null)}
        onOpenBan={(acc) => setBanTarget(acc)}
      />

      <BanModal
        isOpen={Boolean(banTarget)}
        onClose={() => setBanTarget(null)}
        account={banTarget}
        onConfirm={handleConfirmBan}
        loading={banMutation.isPending}
      />

      <Modal
        isOpen={Boolean(suspendShopTarget)}
        onClose={() => setSuspendShopTarget(null)}
        title={tx('تعليق الصالون وإيقاف وصول طاقمه')}
        description={suspendShopTarget?.name || ''}
        size="sm"
      >
        <form onSubmit={handleConfirmSuspendShop} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 font-bold mb-1.5">{tx('سبب التعليق')}</label>
            <textarea
              rows={3}
              required
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder={tx('اكتب سبب تعليق الصالون...')}
              className="w-full bg-ink-950 border border-ink-600 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSuspendShopTarget(null)}
              className="px-4 py-2 rounded-xl bg-ink-900 border border-ink-600 text-slate-300 font-bold"
            >
              {tx('إلغاء')}
            </button>
            <button
              type="submit"
              disabled={suspendShopMutation.isPending}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
            >
              {suspendShopMutation.isPending ? tx('جاري التعليق...') : tx('تأكيد التعليق')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default SuperAdminDashboard
