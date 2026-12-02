import React from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BrandMark } from '../ui/BrandMark'
import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  Receipt,
  Handshake,
  BarChart3,
  Settings,
  Scissors,
  ChevronLeft,
  ChevronRight,
  Zap,
  Calendar,
  UserPlus,
  ShieldCheck,
  LogOut,
  Share2,
  ShieldAlert,
  Activity,
  Database,
  Radio,
} from 'lucide-react'
import { cn, getLocalizedName } from '../../lib/utils'
import { useAuth } from '../../contexts/AuthContext'
import { useLocale } from '../../contexts/LocaleContext'

import { tx } from '../../i18n'
interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggle }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, shop, logout, isOwner } = useAuth()
  const { t } = useLocale()

  let navItems: Array<{
    to: string
    label: string
    icon: any
    shortcut: string
  }> = []

  if (user?.role === 'admin') {
    navItems = [
      { to: '/dashboard', label: tx('مركز القيادة'), icon: ShieldAlert, shortcut: 'D' },
      { to: '/admin/accounts', label: tx('الحسابات والحظر'), icon: Users, shortcut: 'U' },
      { to: '/admin/sessions', label: tx('الدخول والخروج'), icon: Radio, shortcut: 'S' },
      { to: '/admin/activity', label: tx('نشاط الزبائن والسجلات'), icon: Activity, shortcut: 'L' },
      { to: '/admin/data', label: tx('الصالونات والبيانات'), icon: Database, shortcut: 'P' },
    ]
  } else if (user?.role === 'customer') {
    navItems = [
      { to: '/dashboard', label: t('myAccount'), icon: LayoutDashboard, shortcut: 'D' },
      { to: '/book', label: t('newBooking'), icon: Scissors, shortcut: 'B' },
      { to: '/appointments', label: t('myAppointments'), icon: Calendar, shortcut: 'A' },
    ]
  } else if (user?.role === 'barber') {
    navItems = [
      { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard, shortcut: 'D' },
      { to: '/appointments', label: t('appointments'), icon: Calendar, shortcut: 'A' },
      { to: '/quick-entry', label: t('quickEntry'), icon: Zap, shortcut: 'Q' },
      { to: '/transactions', label: t('servicesDone'), icon: ArrowLeftRight, shortcut: 'T' },
      { to: '/settlements', label: t('myDues'), icon: Handshake, shortcut: 'S' },
    ]
  } else {
    navItems = [
      { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard, shortcut: 'D' },
      { to: '/appointments', label: t('appointments'), icon: Calendar, shortcut: 'A' },
      { to: '/share', label: t('shareLink'), icon: Share2, shortcut: 'L' },
      { to: '/transactions', label: t('transactions'), icon: ArrowLeftRight, shortcut: 'T' },
      { to: '/quick-entry', label: t('quickEntry'), icon: Zap, shortcut: 'Q' },
      { to: '/barbers', label: t('barbers'), icon: Users, shortcut: 'B' },
      { to: '/expenses', label: t('expenses'), icon: Receipt, shortcut: 'E' },
      { to: '/settlements', label: t('settlements'), icon: Handshake, shortcut: 'S' },
      { to: '/reports', label: t('reports'), icon: BarChart3, shortcut: 'R' },
      ...(isOwner
        ? [
            { to: '/invitations', label: t('invitations'), icon: UserPlus, shortcut: 'I' },
            { to: '/security', label: t('security'), icon: ShieldCheck, shortcut: 'K' },
            { to: '/settings', label: t('settings'), icon: Settings, shortcut: 'G' },
          ]
        : []),
    ]
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const roleLabel =
    user?.role === 'admin'
      ? tx('المدير العام')
      : user?.role === 'owner'
      ? t('owner')
      : user?.role === 'barber'
      ? t('barber')
      : t('customer')

  return (
    <aside
      className={cn(
        'fixed top-0 h-full z-40 flex flex-col',
        'start-0 border-e',
        'bg-ink-950/85 backdrop-blur-xl border-white/[0.06]',
        'transition-all duration-300 ease-in-out',
        collapsed ? 'w-16' : 'w-60'
      )}
    >
      {/* Logo & Shop Name */}
      <div
        className={cn(
          'flex items-center border-b border-white/[0.06] flex-shrink-0 h-16',
          collapsed ? 'justify-center p-4' : 'gap-3 px-5 py-4'
        )}
      >
        <BrandMark />
        {!collapsed && (
          <div className="overflow-hidden">
            <h1 className="text-white font-bold text-base leading-tight truncate">
              {user?.role === 'admin' ? tx('إدارة المنصة') : getLocalizedName(shop) || 'Barber Craft'}
            </h1>
            <p className="text-slate-500 text-[11px] truncate">
              {user?.role === 'admin' ? tx('لوحة المدير العام الشاملة') : tx("إدارة ومحاسبة الحلاقة")}
            </p>
          </div>
        )}
      </div>

      {/* Nav Links */}
      <nav data-tour="sidebar-nav" className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {navItems.map(({ to, label, icon: Icon, shortcut }) => {
          const isActive =
            to === '/dashboard'
              ? location.pathname === '/dashboard'
              : location.pathname.startsWith(to)
          return (
            <NavLink
              key={to}
              to={to}
              className={cn(
                'flex items-center rounded-xl transition-all duration-200 group relative',
                collapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2',
                isActive
                  ? 'bg-amber-500/15 text-amber-300 font-semibold ring-1 ring-amber-500/15'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
              )}
              title={collapsed ? label : undefined}
            >
              {isActive && (
                <div className="absolute start-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-amber-600 rounded-e-full" />
              )}
              <Icon
                className={cn('flex-shrink-0', collapsed ? 'w-5 h-5' : 'w-4 h-4', isActive && 'text-amber-400')}
                size={18}
              />
              {!collapsed && (
                <>
                  <span className="text-xs font-medium flex-1">{label}</span>
                  <span className="kbd opacity-0 group-hover:opacity-100 transition-opacity">
                    {shortcut}
                  </span>
                </>
              )}
              {/* Tooltip for collapsed */}
              {collapsed && (
                <div
                  className="absolute start-full ms-2 px-2.5 py-1.5 bg-slate-900/95 border border-white/10 text-white text-xs rounded-lg whitespace-nowrap opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all pointer-events-none z-50 shadow-xl"
                >
                  {label}
                </div>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* User Profile & Logout Box */}
      <div data-tour="account" className="p-2 border-t border-white/[0.06]">
        {!collapsed ? (
          <div className="flex items-center justify-between p-2 rounded-xl bg-white/[0.03] border border-white/[0.06]">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-[#ffffff] font-bold text-xs flex-shrink-0">
                {user?.full_name ? user.full_name[0] : 'U'}
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-bold text-white truncate">{user?.full_name || tx("مستخدم")}</p>
                <span className="text-[10px] text-amber-400 font-medium block truncate">{roleLabel}</span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
              title={t('logout')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center p-2.5 text-slate-400 hover:text-red-400 rounded-xl hover:bg-red-500/10 transition-colors"
            title={t('logout')}
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}

        {/* Toggle Button */}
        <button
          onClick={onToggle}
          className={cn(
            'w-full mt-1 flex items-center rounded-xl p-2 text-slate-500 hover:text-white hover:bg-white/[0.04] transition-all',
            collapsed ? 'justify-center' : 'gap-2 px-2.5'
          )}
        >
          {collapsed ? (
            <ChevronLeft className="w-4 h-4" />
          ) : (
            <>
              <ChevronRight className="w-4 h-4" />
              <span className="text-[11px]">{tx("طي القائمة")}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  )
}
export default Sidebar
