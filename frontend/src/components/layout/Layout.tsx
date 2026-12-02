import React, { useState, useEffect } from 'react'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { BrandMark } from '../ui/BrandMark'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { ActingShopBanner } from './ActingShopBanner'
import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  Receipt,
  Handshake,
  BarChart3,
  Settings,
  Scissors,
  Zap,
  Calendar,
  UserPlus,
  ShieldCheck,
  LogOut,
  Share2,
  X,
  ExternalLink,
  ShieldAlert,
  Activity,
  Database,
  Radio,
} from 'lucide-react'
import { cn, getLocalizedName } from '../../lib/utils'
import { useAuth } from '../../contexts/AuthContext'
import { useLocale } from '../../contexts/LocaleContext'
import { API_BASE_URL, CLIENT_ID, apiClient, getAuthToken } from '../../api/client'

import { tx } from '../../i18n'
export const Layout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ajjem_sidebar_collapsed') === '1')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, shop, logout, isOwner, isBarber, isAdmin, actingAs } = useAuth()
  const { direction, t } = useLocale()

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  // Enter / Exit & Page Activity Telemetry for customers, barbers, and owners
  useEffect(() => {
    if (!user?.id || user.role === 'admin' || actingAs) return
    void apiClient.post('/auth/activity', {
      type: 'page_view',
      path: location.pathname,
      title: document.title,
    }, { headers: { 'x-silent-errors': '1' } }).catch(() => undefined)
  }, [user?.id, user?.role, actingAs, location.pathname])

  useEffect(() => {
    if (!user?.id || user.role === 'admin' || actingAs) return
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void apiClient.post('/auth/activity', {
        type: 'heartbeat',
        path: location.pathname,
      }, { headers: { 'x-silent-errors': '1' } }).catch(() => undefined)
    }, 60_000)

    const onPageHide = () => {
      const tk = getAuthToken()
      if (!tk) return
      void fetch(`${API_BASE_URL}/auth/activity`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tk}`,
          'x-client-id': CLIENT_ID,
        },
        body: JSON.stringify({ type: 'page_exit', path: location.pathname }),
        keepalive: true,
      }).catch(() => undefined)
    }

    window.addEventListener('pagehide', onPageHide)
    return () => {
      clearInterval(interval)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [user?.id, user?.role, actingAs, location.pathname])

  // Keyboard shortcuts
  useEffect(() => {
    const shortcuts: Record<string, string> = isAdmin
      ? {
          d: '/dashboard',
          u: '/admin/accounts',
          s: '/admin/sessions',
          l: '/admin/activity',
          p: '/admin/data',
        }
      : {
          d: '/dashboard',
          a: '/appointments',
          l: '/share',
          t: '/transactions',
          q: '/quick-entry',
          b: '/barbers',
          e: '/expenses',
          s: '/settlements',
          r: '/reports',
          i: '/invitations',
          k: '/security',
          g: '/settings',
        }

    const handler = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      const target = e.target
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) return

      const route = shortcuts[e.key.toLowerCase()]
      if (route) {
        e.preventDefault()
        navigate(route)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [navigate, isAdmin])

  // Mobile Bottom Navigation Bar items
  const mobileNav = isAdmin
    ? [
        { to: '/dashboard', label: tx('القيادة'), icon: ShieldAlert },
        { to: '/admin/accounts', label: tx('الحسابات'), icon: Users },
        { to: '/admin/sessions', label: tx('الدخول'), icon: Radio, isCenter: true },
        { to: '/admin/activity', label: tx('النشاط'), icon: Activity },
        { to: '/admin/data', label: tx('البيانات'), icon: Database },
      ]
    : isOwner
    ? [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/appointments', label: t('appointments'), icon: Calendar },
        { to: '/quick-entry', label: t('quickEntry'), icon: Zap, isCenter: true },
        { to: '/transactions', label: t('transactions'), icon: ArrowLeftRight },
        { to: '/share', label: t('shareLink'), icon: Share2 },
      ]
    : isBarber
    ? [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/appointments', label: t('appointments'), icon: Calendar },
        { to: '/quick-entry', label: t('quickEntry'), icon: Zap, isCenter: true },
        { to: '/transactions', label: t('servicesDone'), icon: ArrowLeftRight },
        { to: '/settlements', label: t('myDues'), icon: Handshake },
      ]
    : [
        { to: '/dashboard', label: t('myAccount'), icon: LayoutDashboard },
        { to: '/book', label: t('newBooking'), icon: Scissors, isCenter: true },
        { to: '/appointments', label: t('myAppointments'), icon: Calendar },
      ]

  // Full Drawer Menu items
  const drawerItems = user?.role === 'admin'
    ? [
        { to: '/dashboard', label: tx('مركز القيادة'), icon: ShieldAlert },
        { to: '/admin/accounts', label: tx('الحسابات والحظر'), icon: Users },
        { to: '/admin/sessions', label: tx('الدخول والخروج'), icon: Radio },
        { to: '/admin/activity', label: tx('نشاط الزبائن والسجلات'), icon: Activity },
        { to: '/admin/data', label: tx('الصالونات والبيانات'), icon: Database },
      ]
    : user?.role === 'customer'
    ? [
        { to: '/dashboard', label: t('myAccount'), icon: LayoutDashboard },
        { to: '/book', label: t('newBooking'), icon: Scissors },
        { to: '/appointments', label: t('myAppointments'), icon: Calendar },
      ]
    : user?.role === 'barber'
    ? [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/appointments', label: t('appointments'), icon: Calendar },
        { to: '/quick-entry', label: t('quickEntry'), icon: Zap },
        { to: '/transactions', label: t('servicesDone'), icon: ArrowLeftRight },
        { to: '/settlements', label: t('myDues'), icon: Handshake },
      ]
    : [
        { to: '/dashboard', label: t('dashboard'), icon: LayoutDashboard },
        { to: '/appointments', label: t('appointments'), icon: Calendar },
        { to: '/share', label: t('shareLink'), icon: Share2, highlight: true },
        { to: '/transactions', label: t('transactions'), icon: ArrowLeftRight },
        { to: '/quick-entry', label: t('quickEntry'), icon: Zap },
        { to: '/barbers', label: t('barbers'), icon: Users },
        { to: '/expenses', label: t('expenses'), icon: Receipt },
        { to: '/settlements', label: t('settlements'), icon: Handshake },
        { to: '/reports', label: t('reports'), icon: BarChart3 },
        ...(isOwner
          ? [
              { to: '/invitations', label: t('invitations'), icon: UserPlus },
              { to: '/security', label: t('security'), icon: ShieldCheck },
              { to: '/settings', label: t('settings'), icon: Settings },
            ]
          : []),
      ]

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
    <div className="min-h-screen flex" dir={direction}>
      {/* Desktop Sidebar */}
      <div className="hidden md:block flex-shrink-0 transition-[width] duration-300" style={{ width: collapsed ? 64 : 240 }}>
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => { localStorage.setItem('ajjem_sidebar_collapsed', c ? '0' : '1'); return !c })} />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <ActingShopBanner />
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 overflow-auto">
          <div key={location.pathname} className="p-3 sm:p-5 md:p-6 max-w-screen-2xl mx-auto page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {/* ── Mobile Slide-Over Drawer Navigation ────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" dir={direction}>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-[#141412]/45 backdrop-blur-sm transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer Content */}
          <div
            className={cn(
              'relative w-4/5 max-w-xs bg-ink-900 border-ink-800 h-full shadow-2xl flex flex-col justify-between z-10 animate-fade-in',
              'border-e ms-auto'
            )}
          >
            {/* Drawer Header */}
            <div className="p-4 border-b border-ink-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandMark />
                <div className="overflow-hidden">
                  <h3 className="font-bold text-white text-sm truncate">
                    {getLocalizedName(shop) || 'Barber Craft'}
                  </h3>
                  <span className="text-[10px] text-amber-400 font-semibold block">{roleLabel}</span>
                </div>
              </div>

              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-ink-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Nav Items */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {drawerItems.map((item: any) => {
                const isActive = location.pathname === item.to
                const Icon = item.icon

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all',
                      isActive
                        ? 'bg-amber-500 text-[#ffffff] font-extrabold shadow-md'
                        : item.highlight
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/25 hover:bg-amber-500/20'
                        : 'text-slate-300 hover:bg-ink-800 hover:text-white'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={cn('w-4 h-4', isActive ? 'text-black' : item.highlight ? 'text-amber-400' : 'text-slate-400')} />
                      <span>{item.label}</span>
                    </div>
                    {item.highlight && !isActive && (
                      <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded-md font-bold">
                        {tx("جديد")}
                      </span>
                    )}
                  </NavLink>
                )
              })}

              {/* Public Booking Link Direct Shortcut */}
              <a
                href={shop?.slug ? `/book/${shop.slug}` : "/book"}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-amber-300 hover:bg-ink-800 transition mt-2 border-t border-ink-800 pt-3"
              >
                <div className="flex items-center gap-3">
                  <ExternalLink className="w-4 h-4 text-slate-500" />
                  <span>{tx("صفحة حجز الزبائن")}</span>
                </div>
                <span className="text-[10px] text-slate-500">{tx("معاينة")}</span>
              </a>
            </div>

            {/* Drawer Footer User Box */}
            <div className="p-3 border-t border-ink-800 bg-ink-950/60 space-y-2">
              <div className="flex items-center justify-between p-2 rounded-xl bg-ink-900 border border-ink-800">
                <div className="flex items-center gap-2 overflow-hidden">
                  <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-[#ffffff] font-bold text-xs flex-shrink-0">
                    {user?.full_name ? user.full_name[0] : 'U'}
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-xs font-bold text-white truncate">{user?.full_name || tx("مستخدم")}</p>
                    <span className="text-[10px] text-slate-400 truncate block">{user?.email}</span>
                  </div>
                </div>

                <button
                  onClick={handleLogout}
                  className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition"
                  title={tx("تسجيل الخروج")}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Mobile Bottom Navigation Bar ──────────────────────────────────── */}
      <nav data-tour="mobile-nav" className="fixed bottom-0 end-0 start-0 md:hidden z-40 bg-ink-950/90 backdrop-blur-xl border-t border-white/[0.06] pb-[env(safe-area-inset-bottom)]" aria-label={tx("التنقل السريع")}>
        <div className="flex items-center justify-around h-16">
          {mobileNav.map(({ to, label, icon: Icon, isCenter }) => {
            const isActive = location.pathname === to

            return (
              <NavLink
                key={to}
                to={to}
                className={cn(
                  'flex-1 flex flex-col items-center justify-center h-full py-1 gap-1 transition-all relative',
                  isActive ? 'text-amber-400 font-bold' : 'text-slate-400 hover:text-slate-200'
                )}
              >
                {isCenter ? (
                  <div className="relative -top-3 w-12 h-12 rounded-full bg-amber-500 flex items-center justify-center shadow-lg border-2 border-ink-900 active:scale-95 transition-transform">
                    <Icon className="w-5 h-5 text-black" />
                  </div>
                ) : (
                  <Icon className={cn('w-5 h-5', isActive && 'text-amber-400')} />
                )}
                <span className={cn('text-[11px] leading-none', isCenter && '-mt-1.5 font-bold text-amber-400')}>
                  {label}
                </span>
                {isActive && !isCenter && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-600 absolute bottom-1" />
                )}
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
export default Layout
