import { createContext, useContext, useEffect, useState, useCallback, useMemo, type ReactNode } from 'react'
import { API_BASE_URL, CLIENT_ID, clearAuthToken, getAuthToken } from '../api/client'

import { tx, txServer } from '../i18n'
export interface AuthUser {
  id: string
  email: string
  full_name: string
  phone?: string
  role: 'owner' | 'barber' | 'customer' | 'admin'
  shop_id: string | null
  barber_id?: string | null
  is_banned?: boolean
  ban_reason?: string | null
  banned_until?: string | null
}

export interface AuthShop {
  id: string
  name: string
  name_ar: string
  slug: string
  address: string
  phone: string
  working_hours: string
  logo_url?: string
  pin_enabled: boolean
  pin_settings?: Record<string, boolean>
}

interface AuthContextType {
  user: AuthUser | null
  shop: AuthShop | null
  token: string | null
  isAuthenticated: boolean
  isOwner: boolean
  isBarber: boolean
  isCustomer: boolean
  isAdmin: boolean
  loading: boolean
  login: (email: string, password: string) => Promise<{ user: AuthUser; shop: AuthShop | null }>
  logout: () => void
  refreshMe: () => Promise<void>
  setAuth: (token: string, user: AuthUser, shop: AuthShop | null) => void
}

const PROFILE_CACHE_KEY = 'ajjem_profile_cache'

function readProfileCache(): { user: AuthUser; shop: AuthShop | null } | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeProfileCache(user: AuthUser | null, shop: AuthShop | null) {
  try {
    if (user) localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({ user, shop }))
    else localStorage.removeItem(PROFILE_CACHE_KEY)
  } catch { /* storage full / private mode */ }
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [shop, setShop] = useState<AuthShop | null>(null)
  const [token, setToken] = useState<string | null>(() => getAuthToken())
  const [loading, setLoading] = useState(true)

  const setAuth = useCallback((tk: string, u: AuthUser, s: AuthShop | null) => {
    clearAuthToken()
    localStorage.setItem('barbercraft_token', tk)
    writeProfileCache(u, s)
    setToken(tk)
    setUser(u)
    setShop(s)
  }, [])

  const clearLocalSession = useCallback(() => {
    clearAuthToken()
    writeProfileCache(null, null)
    sessionStorage.removeItem('barbercraft_pin_token')
    sessionStorage.removeItem('ajjem_pin_token')
    setToken(null)
    setUser(null)
    setShop(null)
  }, [])

  const logout = useCallback(() => {
    const currentToken = getAuthToken()
    if (currentToken) {
      void fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentToken}`, 'x-client-id': CLIENT_ID },
        keepalive: true,
      }).catch(() => undefined)
    }
    clearLocalSession()
  }, [clearLocalSession])

  const refreshMe = useCallback(async () => {
    const tk = getAuthToken()
    if (!tk) { setLoading(false); return }
    try {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${tk}`, 'x-client-id': CLIENT_ID },
      })
      if (res.status === 401 || res.status === 403) { clearLocalSession(); return }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (data.success) {
        setUser(data.user)
        setShop(data.shop)
        setToken(tk)
        writeProfileCache(data.user, data.shop)
      } else {
        clearLocalSession()
      }
    } catch {
      // Network / server hiccup: keep the session and fall back to the cached
      // profile instead of kicking the user out mid-shift.
      const cached = readProfileCache()
      if (cached) {
        setUser(cached.user)
        setShop(cached.shop)
        setToken(tk)
      }
    } finally {
      setLoading(false)
    }
  }, [clearLocalSession])

  useEffect(() => { refreshMe() }, [refreshMe])

  // Any API call that comes back 401 or banned 403 ends the session everywhere in the app.
  useEffect(() => {
    const onExpired = () => clearLocalSession()
    window.addEventListener('ajjem:session-expired', onExpired)
    window.addEventListener('ajjem:account-banned', onExpired)
    return () => {
      window.removeEventListener('ajjem:session-expired', onExpired)
      window.removeEventListener('ajjem:account-banned', onExpired)
    }
  }, [clearLocalSession])

  // Keep multiple tabs in sync (login / logout in another tab).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'barbercraft_token') {
        if (!e.newValue) { setToken(null); setUser(null); setShop(null) }
        else void refreshMe()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refreshMe])

  const login = useCallback(async (email: string, password: string) => {
    let res: Response
    try {
      res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-client-id': CLIENT_ID },
        body: JSON.stringify({ email, password }),
      })
    } catch {
      throw new Error(tx("تعذر الاتصال بالخادم، تحقق من اتصالك بالإنترنت"))
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.success) throw new Error(data.error ? txServer(data.error) : tx("فشل تسجيل الدخول"))
    setAuth(data.token, data.user, data.shop)
    return { user: data.user, shop: data.shop }
  }, [setAuth])

  const value = useMemo<AuthContextType>(() => ({
    user, shop, token,
    isAuthenticated: !!user,
    isOwner: user?.role === 'owner',
    isBarber: user?.role === 'barber',
    isCustomer: user?.role === 'customer',
    isAdmin: user?.role === 'admin',
    loading,
    login, logout, refreshMe, setAuth,
  }), [user, shop, token, loading, login, logout, refreshMe, setAuth])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
