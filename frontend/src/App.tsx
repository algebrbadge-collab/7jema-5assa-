import React, { Fragment, Suspense, lazy, useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { Layout } from './components/layout/Layout'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { AuthProvider } from './contexts/AuthContext'
import { LocaleProvider, useLocale } from './contexts/LocaleContext'
import { RealtimeProvider } from './contexts/RealtimeContext'
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/ProtectedRoute'
import { PinModal } from './components/ui/PinModal'
import { OfflineBanner } from './components/ui/OfflineBanner'
import { UpdateNotifier } from './components/ui/UpdateNotifier'
import { TourProvider } from './components/tour/TourProvider'

import { tx } from './i18n'
// Public SaaS Pages
const Landing = lazy(() => import('./pages/Landing').then((m) => ({ default: m.Landing })))
const Login = lazy(() => import('./pages/auth/Login').then((m) => ({ default: m.Login })))
const Register = lazy(() => import('./pages/auth/Register').then((m) => ({ default: m.Register })))
const InviteAccept = lazy(() => import('./pages/auth/InviteAccept').then((m) => ({ default: m.InviteAccept })))
const BookAppointment = lazy(() => import('./pages/BookAppointment').then((m) => ({ default: m.BookAppointment })))

// Protected Dashboard Pages
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const Appointments = lazy(() => import('./pages/Appointments').then((m) => ({ default: m.Appointments })))
const Barbers = lazy(() => import('./pages/Barbers').then((m) => ({ default: m.Barbers })))
const Transactions = lazy(() => import('./pages/Transactions').then((m) => ({ default: m.Transactions })))
const Expenses = lazy(() => import('./pages/Expenses').then((m) => ({ default: m.Expenses })))
const Settlements = lazy(() => import('./pages/Settlements').then((m) => ({ default: m.Settlements })))
const Reports = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Reports })))
const QuickEntry = lazy(() => import('./pages/QuickEntry').then((m) => ({ default: m.QuickEntry })))
const Invitations = lazy(() => import('./pages/Invitations').then((m) => ({ default: m.Invitations })))
const SecuritySettings = lazy(() => import('./pages/SecuritySettings').then((m) => ({ default: m.SecuritySettings })))
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })))
const ShareBookingLink = lazy(() => import('./pages/ShareBookingLink').then((m) => ({ default: m.ShareBookingLink })))
const SuperAdminDashboard = lazy(() => import('./pages/admin/SuperAdminDashboard').then((m) => ({ default: m.SuperAdminDashboard })))

const PageLoader = () => (
  <div className="space-y-5 animate-fade-in p-1" role="status" aria-label={tx("جاري التحميل")}>
    <div className="skeleton h-24 w-full rounded-3xl" />
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}
    </div>
    <div className="skeleton h-72 w-full rounded-2xl" />
  </div>
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Realtime events invalidate caches, so data can stay fresh longer.
      staleTime: 1000 * 60,
      gcTime: 1000 * 60 * 10,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: (failureCount, error: any) => {
        const status = error?.status
        if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) return false
        return failureCount < 2
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
    mutations: {
      retry: false,
    },
  },
})

// Global PIN listener wrapper
function GlobalPinListener() {
  const client = useQueryClient()
  const [pinOpen, setPinOpen] = useState(false)
  const [pinDesc, setPinDesc] = useState(tx("هذا الإجراء محمي برمز PIN للأمان."))

  useEffect(() => {
    const handler = (e: any) => {
      if (e.detail?.error) {
        setPinDesc(e.detail.error)
      }
      setPinOpen(true)
    }
    window.addEventListener('barbercraft:require_pin', handler)
    window.addEventListener('ajjem:require_pin', handler)
    return () => {
      window.removeEventListener('barbercraft:require_pin', handler)
      window.removeEventListener('ajjem:require_pin', handler)
    }
  }, [])

  return (
    <PinModal
      isOpen={pinOpen}
      onClose={() => setPinOpen(false)}
      onSuccess={() => {
        // PIN cleared: refetch everything that was blocked instead of reloading the app
        setPinOpen(false)
        client.invalidateQueries()
      }}
      description={pinDesc}
    />
  )
}

/**
 * Re-mount the routed UI when the language changes, so every translated string
 * (including ones computed once in effects, constants and memoised values) is
 * rendered again in the new language. Server data stays in the React Query
 * cache, so this is instant and does not refetch.
 */
function LocaleRemount({ children }: { children: React.ReactNode }) {
  const { locale } = useLocale()
  return <Fragment key={locale}>{children}</Fragment>
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthProvider>
            <RealtimeProvider>
              <BrowserRouter>
            <LocaleRemount>
            <TourProvider>
            <GlobalPinListener />
            <OfflineBanner />
            <UpdateNotifier />
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* ── Public Routes ────────────────────────────────────────── */}
                <Route path="/" element={<Landing />} />
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <Login />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicOnlyRoute>
                      <Register />
                    </PublicOnlyRoute>
                  }
                />
                <Route path="/invite/:token" element={<InviteAccept />} />
                <Route path="/book" element={<BookAppointment />} />
                <Route path="/book/:shopSlug" element={<BookAppointment />} />

                {/* ── Protected SaaS Dashboard Routes ─────────────────────── */}
                <Route
                  element={
                    <ProtectedRoute>
                      <Layout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/appointments" element={<Appointments />} />
                  <Route path="/share" element={<ProtectedRoute roles={['owner']}><ShareBookingLink /></ProtectedRoute>} />
                  <Route path="/quick-entry" element={<ProtectedRoute roles={['owner', 'barber']}><QuickEntry /></ProtectedRoute>} />
                  <Route path="/transactions" element={<ProtectedRoute roles={['owner', 'barber']}><Transactions /></ProtectedRoute>} />
                  <Route path="/settlements" element={<ProtectedRoute roles={['owner', 'barber']}><Settlements /></ProtectedRoute>} />
                  <Route path="/barbers" element={<ProtectedRoute roles={['owner']}><Barbers /></ProtectedRoute>} />
                  <Route path="/expenses" element={<ProtectedRoute roles={['owner']}><Expenses /></ProtectedRoute>} />
                  <Route path="/reports" element={<ProtectedRoute roles={['owner']}><Reports /></ProtectedRoute>} />
                  <Route path="/invitations" element={<ProtectedRoute roles={['owner']}><Invitations /></ProtectedRoute>} />
                  <Route path="/security" element={<ProtectedRoute roles={['owner']}><SecuritySettings /></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute roles={['owner']}><Settings /></ProtectedRoute>} />
                  <Route path="/admin" element={<ProtectedRoute roles={['admin']}><SuperAdminDashboard initialTab="overview" /></ProtectedRoute>} />
                  <Route path="/admin/accounts" element={<ProtectedRoute roles={['admin']}><SuperAdminDashboard initialTab="accounts" /></ProtectedRoute>} />
                  <Route path="/admin/sessions" element={<ProtectedRoute roles={['admin']}><SuperAdminDashboard initialTab="sessions" /></ProtectedRoute>} />
                  <Route path="/admin/activity" element={<ProtectedRoute roles={['admin']}><SuperAdminDashboard initialTab="activity" /></ProtectedRoute>} />
                  <Route path="/admin/data" element={<ProtectedRoute roles={['admin']}><SuperAdminDashboard initialTab="data" /></ProtectedRoute>} />
                </Route>

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            </TourProvider>
            </LocaleRemount>
            </BrowserRouter>

          {/* Global Toast Notifications */}
          <Toaster
            position="bottom-left"
            toastOptions={{
              duration: 3500,
              style: {
                background: '#ffffff',
                color: '#1b1a18',
                border: '1px solid #e5e1d9',
                borderRadius: '14px',
                fontSize: '13px',
                fontFamily: 'inherit',
                boxShadow: '0 12px 28px -12px rgba(20, 20, 18, 0.22)',
                backdropFilter: 'blur(12px)',
                maxWidth: '380px',
              },
              success: {
                iconTheme: {
                  primary: '#2b8c55',
                  secondary: '#ffffff',
                },
              },
              error: {
                iconTheme: {
                  primary: '#cf3e2c',
                  secondary: '#ffffff',
                },
              },
            }}
          />
            </RealtimeProvider>
          </AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
