import React, { useState } from 'react'
import {
  Ban,
  ShieldCheck,
  LogOut,
  Clock,
  Globe,
  Monitor,
  Calendar,
  Activity,
  DollarSign,
  UserCheck,
  UserX,
  Scissors,
  Building2,
  Phone,
  Mail,
  Pencil,
  Gauge,
} from 'lucide-react'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/Badge'
import {
  useAdminAccountDossier,
  useForceLogoutAccount,
  useRevokeSession,
  useUnbanAccount,
  useUpdateAccountModeration,
} from '../../hooks/useAdmin'
import { formatTND, getLocalizedName, cn } from '../../lib/utils'
import {
  AccountStatusBadge,
  RoleBadge,
  SessionStatusBadge,
  formatDuration,
  formatTimestamp,
} from './adminHelpers'
import { tx } from '../../i18n'

interface AccountDossierModalProps {
  userId: string | null
  currentAdminId?: string
  onClose: () => void
  onOpenBan: (account: { id: string; full_name: string; email: string; role: string }) => void
  onEdit?: (account: { id: string; full_name: string; email: string; phone?: string | null; role: string; is_verified?: boolean }) => void
  onControlShop?: (shop: { id: string; name: string }) => void
}

export const AccountDossierModal: React.FC<AccountDossierModalProps> = ({
  userId,
  currentAdminId,
  onClose,
  onOpenBan,
  onEdit,
  onControlShop,
}) => {
  const [activeTab, setActiveTab] = useState<'sessions' | 'timeline' | 'records'>('sessions')
  const { data: dossier, isLoading } = useAdminAccountDossier(userId)
  const unbanMutation = useUnbanAccount()
  const forceLogoutMutation = useForceLogoutAccount()
  const revokeSessionMutation = useRevokeSession()
  const updateModerationMutation = useUpdateAccountModeration()

  const user = dossier?.user
  const sessions = dossier?.sessions || []
  const timeline = dossier?.timeline || []
  const appointments = dossier?.appointments || []
  const transactions = dossier?.transactions || []
  const shop = dossier?.shop
  const summary = dossier?.summary

  const isSelf = user?.id === currentAdminId

  return (
    <Modal
      isOpen={Boolean(userId)}
      onClose={onClose}
      title={user ? `${tx('ملف الحساب الشامل')}: ${user.full_name}` : tx('ملف الحساب الشامل')}
      description={user?.email || ''}
      size="xl"
    >
      {isLoading || !user ? (
        <div className="space-y-4 py-8">
          <div className="skeleton h-24 rounded-2xl" />
          <div className="grid grid-cols-3 gap-3">
            <div className="skeleton h-16 rounded-xl" />
            <div className="skeleton h-16 rounded-xl" />
            <div className="skeleton h-16 rounded-xl" />
          </div>
          <div className="skeleton h-48 rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-5 text-xs">
          {/* Identity & Moderation Bar */}
          <div className="p-4 rounded-2xl bg-ink-900 border border-ink-600 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-black text-white">{user.full_name}</h3>
                  <RoleBadge role={user.role} />
                  <AccountStatusBadge user={user} />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-slate-400">
                  <span className="flex items-center gap-1 font-mono" dir="ltr">
                    <Mail className="w-3.5 h-3.5 text-amber-400" />
                    {user.email}
                  </span>
                  {user.phone && (
                    <span className="flex items-center gap-1 font-mono" dir="ltr">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      {user.phone}
                    </span>
                  )}
                  {user.last_ip && (
                    <span className="flex items-center gap-1 font-mono" dir="ltr">
                      <Globe className="w-3.5 h-3.5 text-blue-400" />
                      {user.last_ip}
                    </span>
                  )}
                  {user.parsed_device && user.parsed_device.browser !== 'Unknown' && (
                    <span className="flex items-center gap-1">
                      <Monitor className="w-3.5 h-3.5 text-purple-400" />
                      {user.parsed_device.browser} / {user.parsed_device.os}
                    </span>
                  )}
                </div>
                {shop && (
                  <p className="text-slate-300 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>{tx('الصالون')}:</span>
                    <strong className="text-white">{getLocalizedName(shop)}</strong>
                    {!shop.is_active && <Badge variant="danger">{tx('صالون معلّق')}</Badge>}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {shop && onControlShop && (
                  <button
                    type="button"
                    onClick={() => onControlShop({ id: shop.id, name: getLocalizedName(shop) })}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white font-bold flex items-center gap-1.5"
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    <span>{tx('تحكم كامل في صالونه')}</span>
                  </button>
                )}
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(user)}
                    className="px-3 py-1.5 rounded-xl bg-ink-800 hover:bg-ink-700 border border-ink-600 text-slate-200 font-bold flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{tx('تعديل وكلمة المرور')}</span>
                  </button>
                )}
              {!isSelf && (
                <>
                  {user.is_banned ? (
                    <button
                      type="button"
                      onClick={() => unbanMutation.mutate(user.id)}
                      disabled={unbanMutation.isPending}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{tx('رفع الحظر')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenBan(user)}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1.5"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{tx('حظر الحساب')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => forceLogoutMutation.mutate(user.id)}
                    disabled={forceLogoutMutation.isPending}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-bold flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{tx('طرد من جميع الجلسات')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateModerationMutation.mutate({
                        id: user.id,
                        is_verified: !user.is_verified,
                      })
                    }
                    disabled={updateModerationMutation.isPending}
                    className="px-3 py-1.5 rounded-xl bg-ink-800 hover:bg-ink-700 border border-ink-600 text-slate-200 font-bold flex items-center gap-1.5"
                  >
                    {user.is_verified ? <UserX className="w-3.5 h-3.5 text-amber-400" /> : <UserCheck className="w-3.5 h-3.5 text-emerald-400" />}
                    <span>{user.is_verified ? tx('إلغاء التفعيل') : tx('تفعيل الحساب')}</span>
                  </button>
                </>
              )}
              </div>
            </div>

            {user.is_banned && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold">{tx('سبب الحظر')}: </span>
                  <span>{user.ban_reason || tx('بدون سبب محدد')}</span>
                </div>
                <span className="text-[11px] text-rose-300 font-mono">
                  {user.banned_until ? `${tx('حتى')}: ${formatTimestamp(user.banned_until)}` : tx('حظر دائم')}
                </span>
              </div>
            )}
          </div>

          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-ink-900 border border-ink-600">
              <span className="text-slate-400 block text-[11px]">{tx('عدد الجلسات / الدخول')}</span>
              <span className="text-base font-black text-white mt-0.5 block">
                {summary?.total_sessions || 0} <span className="text-[11px] text-emerald-400">({summary?.active_sessions || 0} {tx('نشطة')})</span>
              </span>
            </div>
            <div className="p-3 rounded-xl bg-ink-900 border border-ink-600">
              <span className="text-slate-400 block text-[11px]">{tx('آخر دخول')}</span>
              <span className="text-xs font-bold text-slate-200 mt-1 block font-mono" dir="ltr">
                {formatTimestamp(user.last_login_at)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-ink-900 border border-ink-600">
              <span className="text-slate-400 block text-[11px]">{tx('المواعيد')}</span>
              <span className="text-base font-black text-blue-300 mt-0.5 block">
                {summary?.total_appointments || 0}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-ink-900 border border-ink-600">
              <span className="text-slate-400 block text-[11px]">
                {user.role === 'customer' ? tx('إجمالي الإنفاق') : tx('إجمالي الإيرادات')}
              </span>
              <span className="text-base font-black text-emerald-400 mt-0.5 block">
                {formatTND(summary?.total_spent || 0)}
              </span>
            </div>
          </div>

          {/* Sub-Tabs */}
          <div className="flex gap-1.5 p-1 bg-ink-900 rounded-xl border border-ink-600">
            {[
              { id: 'sessions', label: `${tx('الدخول والخروج والجلسات')} (${sessions.length})`, icon: Clock },
              { id: 'timeline', label: `${tx('كل النشاط والأحداث')} (${timeline.length})`, icon: Activity },
              { id: 'records', label: `${tx('الحجوزات والمعاملات')} (${appointments.length + transactions.length})`, icon: DollarSign },
            ].map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold transition-all',
                    activeTab === tab.id
                      ? 'bg-amber-500 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate">{tab.label}</span>
                </button>
              )
            })}
          </div>

          {/* Tab Content */}
          {activeTab === 'sessions' && (
            <div className="space-y-2 max-h-80 overflow-y-auto pe-1">
              {sessions.length === 0 ? (
                <p className="text-center text-slate-500 py-8">{tx('لا توجد جلسات مسجلة لهذا الحساب')}</p>
              ) : (
                sessions.map((s: any) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-ink-900 border border-ink-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <SessionStatusBadge status={s.status} />
                        <span className="text-slate-200 font-bold">
                          {s.parsed_device?.browser} • {s.parsed_device?.os} ({s.parsed_device?.device})
                        </span>
                        {s.current_path && (
                          <span className="text-[11px] font-mono text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded" dir="ltr">
                            {s.current_path}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        <span>
                          <strong className="text-emerald-400">{tx('دخول')}:</strong>{' '}
                          <span className="font-mono" dir="ltr">{formatTimestamp(s.entered_at)}</span>
                        </span>
                        <span>
                          <strong className="text-blue-400">{tx('آخر نشاط')}:</strong>{' '}
                          <span className="font-mono" dir="ltr">{formatTimestamp(s.last_active_at)}</span>
                        </span>
                        <span>
                          <strong className="text-rose-400">{tx('خروج')}:</strong>{' '}
                          <span className="font-mono" dir="ltr">{s.exited_at ? formatTimestamp(s.exited_at) : tx('مازال متصلاً')}</span>
                        </span>
                        <span>
                          <strong className="text-slate-300">{tx('المدة')}:</strong> {formatDuration(s.duration_seconds)}
                        </span>
                        {s.ip_address && (
                          <span className="font-mono" dir="ltr">IP: {s.ip_address}</span>
                        )}
                      </div>
                      {s.revoke_reason && (
                        <p className="text-[11px] text-amber-400">
                          {tx('سبب الإنهاء')}: {s.revoke_reason}
                        </p>
                      )}
                    </div>

                    {(s.status === 'ONLINE' || s.status === 'ACTIVE') && !isSelf && (
                      <button
                        type="button"
                        onClick={() => revokeSessionMutation.mutate(s.id)}
                        disabled={revokeSessionMutation.isPending}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-bold flex-shrink-0"
                      >
                        {tx('إنهاء الجلسة')}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="space-y-2 max-h-80 overflow-y-auto pe-1">
              {timeline.length === 0 ? (
                <p className="text-center text-slate-500 py-8">{tx('لا توجد أحداث مسجلة بعد')}</p>
              ) : (
                timeline.map((evt: any) => (
                  <div
                    key={evt.id}
                    className="p-3 rounded-xl bg-ink-900 border border-ink-600 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={evt.category === 'moderation' || evt.category === 'security' ? 'danger' : evt.category === 'auth' ? 'amber' : 'info'}>
                          {evt.event_type}
                        </Badge>
                        <span className="text-white font-semibold">{evt.summary || evt.event_type}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        {evt.path && <span className="font-mono text-slate-300" dir="ltr">{evt.path}</span>}
                        {evt.ip_address && evt.ip_address !== 'unknown' && (
                          <span className="font-mono" dir="ltr">IP: {evt.ip_address}</span>
                        )}
                        {evt.details && Object.keys(evt.details).length > 0 && (
                          <span className="font-mono text-slate-500 truncate max-w-md" dir="ltr">
                            {JSON.stringify(evt.details)}
                          </span>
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
          )}

          {activeTab === 'records' && (
            <div className="space-y-4 max-h-80 overflow-y-auto pe-1">
              {appointments.length > 0 && (
                <div>
                  <h4 className="text-slate-300 font-bold mb-2 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-blue-400" />
                    <span>{tx('المواعيد والحجوزات')} ({appointments.length})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {appointments.slice(0, 25).map((a: any) => (
                      <div key={a.id} className="p-2.5 rounded-xl bg-ink-900 border border-ink-600 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-white font-bold">
                            {getLocalizedName(a.services) || tx('خدمة')} — {a.customer_name}
                          </p>
                          <p className="text-slate-400 text-[11px]">
                            {a.appointment_date} {a.appointment_time}
                            {a.shops ? ` • ${getLocalizedName(a.shops)}` : ''}
                            {a.barbers ? ` • ${getLocalizedName(a.barbers)}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-emerald-400 font-bold">{formatTND(Number(a.total_price || 0))}</span>
                          <Badge variant={a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'amber'}>
                            {a.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {transactions.length > 0 && (
                <div>
                  <h4 className="text-slate-300 font-bold mb-2 flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{tx('المعاملات المالية')} ({transactions.length})</span>
                  </h4>
                  <div className="space-y-1.5">
                    {transactions.slice(0, 25).map((t: any) => (
                      <div key={t.id} className="p-2.5 rounded-xl bg-ink-900 border border-ink-600 flex items-center justify-between gap-2">
                        <div>
                          <p className="text-white font-bold">{t.service_name_snapshot}</p>
                          <p className="text-slate-400 text-[11px]" dir="ltr">{formatTimestamp(t.transaction_date)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-emerald-400 font-bold">{formatTND(Number(t.service_price_snapshot || 0))}</span>
                          {t.is_void && <Badge variant="danger">{tx('ملغاة')}</Badge>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {appointments.length === 0 && transactions.length === 0 && (
                <p className="text-center text-slate-500 py-8">{tx('لا توجد حجوزات أو معاملات لهذا الحساب')}</p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
