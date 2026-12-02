import axios from 'axios'
import toast from 'react-hot-toast'

import { tx, txServer } from '../i18n'
import { ACT_AS_HEADER, getActingShop } from '../lib/actingShop'
const CONFIGURED_API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3001/api' : '/api')

// Safety net: a production build served from a real domain must never talk to
// a developer's localhost API (e.g. if a local .env leaked into the build).
const isLocalApi = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(CONFIGURED_API_URL)
const isLocalPage = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)
const RAW_API_URL = !import.meta.env.DEV && isLocalApi && !isLocalPage ? '/api' : CONFIGURED_API_URL
export const API_BASE_URL = RAW_API_URL.endsWith('/api') ? RAW_API_URL : `${RAW_API_URL.replace(/\/+$/, '')}/api`

const TOKEN_KEYS = ['barbercraft_token', 'ajjem_token', 'auth_token'] as const
const PIN_KEYS = ['barbercraft_pin_token', 'ajjem_pin_token'] as const

export function getAuthToken(): string | null {
  for (const key of TOKEN_KEYS) {
    const value = localStorage.getItem(key)
    if (value) return value
  }
  return null
}

export function clearAuthToken() {
  TOKEN_KEYS.forEach((key) => localStorage.removeItem(key))
}

/** Stable id for this browser tab, so realtime can tell "my own" actions apart. */
export const CLIENT_ID: string = (() => {
  try {
    const existing = sessionStorage.getItem('ajjem_client_id')
    if (existing) return existing
    const id = crypto.randomUUID()
    sessionStorage.setItem('ajjem_client_id', id)
    return id
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36)
  }
})()

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 20000,
})

// Request interceptor: attach Auth token, PIN token and client id
apiClient.interceptors.request.use(
  (config) => {
    const token = getAuthToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    for (const key of PIN_KEYS) {
      const pinToken = sessionStorage.getItem(key)
      if (pinToken) {
        config.headers['x-pin-token'] = pinToken
        break
      }
    }
    config.headers['x-client-id'] = CLIENT_ID
    const actingShop = getActingShop()
    if (actingShop) config.headers[ACT_AS_HEADER] = actingShop.id
    return config
  },
  (error) => Promise.reject(error)
)

// Toast de-duplication: one message per kind, not one per failing request.
const TOAST_IDS = {
  session: 'api-session-expired',
  server: 'api-server-error',
  network: 'api-network-error',
  rate: 'api-rate-limited',
}

// Response interceptor
apiClient.interceptors.response.use(
  (response) => {
    if (response.data && response.data.success !== undefined && response.data.data !== undefined) {
      return { ...response, data: response.data.data, meta: response.data.meta }
    }
    return response
  },
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error)

    if (error.response) {
      const { status, data } = error.response
      const message = txServer(data?.error || data?.message || '') || tx("حدث خطأ في الخادم")
      const silent = Boolean(error.config?.headers?.['x-silent-errors'])

      if (status === 403 && data?.require_pin) {
        window.dispatchEvent(new CustomEvent('barbercraft:require_pin', { detail: { error: message } }))
        return Promise.reject({ message, status: 403, requirePin: true })
      }
      if (status === 403 && data?.banned) {
        clearAuthToken()
        toast.error(message, { id: TOAST_IDS.session, duration: 6000 })
        window.dispatchEvent(new CustomEvent('ajjem:account-banned', { detail: data }))
        return Promise.reject({ message, status: 403, banned: true, banReason: data?.ban_reason, bannedUntil: data?.banned_until })
      }
      if (status === 401) {
        const hadToken = Boolean(getAuthToken())
        clearAuthToken()
        if (hadToken) {
          toast.error(tx("انتهت الجلسة، يرجى تسجيل الدخول"), { id: TOAST_IDS.session })
          window.dispatchEvent(new CustomEvent('ajjem:session-expired'))
        }
      } else if (status === 429 && !silent) {
        toast.error(message, { id: TOAST_IDS.rate })
      } else if (status >= 500 && !silent) {
        toast.error(tx("خطأ في الخادم، يرجى المحاولة لاحقاً"), { id: TOAST_IDS.server })
      }
      return Promise.reject({ message, status, details: Array.isArray(data?.details) ? data.details.map((d: any) => ({ ...d, message: txServer(d?.message) })) : data?.details, requestId: data?.request_id })
    } else if (error.request) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      toast.error(offline ? tx("أنت غير متصل بالإنترنت") : tx("تعذر الاتصال بالخادم، تحقق من اتصالك"), { id: TOAST_IDS.network })
      return Promise.reject({ message: tx("لا يوجد اتصال بالشبكة"), status: 0 })
    }
    return Promise.reject(error)
  }
)

export default apiClient
