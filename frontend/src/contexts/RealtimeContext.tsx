import { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { audioManager } from '../lib/audio'
import { RealtimeStream, type StreamStatus } from '../lib/realtimeStream'
import { useAuth } from './AuthContext'
import { API_BASE_URL, CLIENT_ID, apiClient, getAuthToken } from '../api/client'

import { tx } from '../i18n'
export type RealtimeStatus = 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'OFFLINE' | 'DISCONNECTED' | 'ERROR'

export interface RealtimeEvent {
  seq?: number
  resource: string
  action: 'created' | 'updated' | 'deleted'
  record_id?: string | null
  data?: Record<string, any> | null
  actor?: { user_id: string | null; role: string; client_id: string | null } | null
  at: string
}

interface RealtimeContextType {
  status: RealtimeStatus
  lastEventTime: Date | null
  eventCount: number
  retryInMs: number | null
  soundEnabled: boolean
  toggleSound: () => void
  reconnect: () => void
}

const RealtimeContext = createContext<RealtimeContextType | null>(null)

// Which cached queries each server resource affects.
const RESOURCE_QUERY_KEYS: Record<string, string[][]> = {
  appointments: [['appointments'], ['dashboard']],
  transactions: [['transactions'], ['dashboard'], ['settlements'], ['report-pnl'], ['report-cashflow'], ['barbers']],
  expenses: [['expenses'], ['expense-categories'], ['dashboard'], ['report-pnl'], ['report-cashflow']],
  settlements: [['settlements'], ['dashboard'], ['report-cashflow'], ['barbers']],
  barbers: [['barbers'], ['dashboard'], ['settlements']],
  services: [['services']],
  settings: [['settings'], ['services']],
  invitations: [['invitations'], ['barbers']],
  shop: [['shop']],
  admin_activity: [['admin-overview'], ['admin-accounts'], ['admin-sessions'], ['admin-activity'], ['admin-shops'], ['admin-data']],
}

const STATUS_LABELS = (): Record<string, string> => ({
  confirmed: tx("تم التأكيد"),
  completed: tx("مكتمل"),
  cancelled: tx("ملغي"),
  pending: tx("معلق"),
})

const toastStyle = (accent: string) => ({
  background: '#ffffff',
  border: "1px solid #e5e1d9",
  borderInlineStart: `3px solid ${accent}`,
  color: '#1b1a18',
  padding: '10px 14px',
})

function mapStreamStatus(s: StreamStatus): RealtimeStatus {
  switch (s) {
    case 'open': return 'CONNECTED'
    case 'connecting': return 'CONNECTING'
    case 'reconnecting': return 'RECONNECTING'
    case 'offline': return 'OFFLINE'
    case 'closed': return 'DISCONNECTED'
    default: return 'CONNECTING'
  }
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { user, shop } = useAuth()
  const [status, setStatus] = useState<RealtimeStatus>('DISCONNECTED')
  const [lastEventTime, setLastEventTime] = useState<Date | null>(null)
  const [eventCount, setEventCount] = useState(0)
  const [retryInMs, setRetryInMs] = useState<number | null>(null)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => audioManager.isEnabled())

  const streamRef = useRef<RealtimeStream | null>(null)
  const pendingKeys = useRef<Map<string, string[]>>(new Map())
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const supabaseChannelRef = useRef<RealtimeChannel | null>(null)

  const shopId = user?.shop_id || shop?.id || null
  const userId = user?.id || null
  const isAdmin = user?.role === 'admin'

  const toggleSound = useCallback(() => {
    const next = audioManager.toggle()
    setSoundEnabled(next)
    if (next) toast.success(tx("تم تفعيل التنبيهات الصوتية"))
    else toast(tx("تم كتم التنبيهات الصوتية"))
  }, [])

  // Coalesce invalidations from bursts of events into a single refetch wave.
  const scheduleInvalidate = useCallback((keys: string[][], delayMs = 150) => {
    keys.forEach((key) => pendingKeys.current.set(key.join(':'), key))
    if (flushTimer.current) return
    flushTimer.current = setTimeout(() => {
      flushTimer.current = null
      const batch = Array.from(pendingKeys.current.values())
      pendingKeys.current.clear()
      batch.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }))
    }, delayMs)
  }, [queryClient])

  const resyncEverything = useCallback(() => {
    queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'health' })
    window.dispatchEvent(new CustomEvent('ajjem:realtime-change', { detail: { table: '*', payload: null } }))
    window.dispatchEvent(new CustomEvent('ajjem:appointment-change', { detail: null }))
  }, [queryClient])

  const notify = useCallback((evt: RealtimeEvent) => {
    const isOwnAction = evt.actor?.client_id === CLIENT_ID
    if (isOwnAction || document.visibilityState === 'hidden' && evt.resource !== 'appointments') return
    const d = evt.data
    if (!d) return

    if (evt.resource === 'appointments') {
      if (evt.action === 'created') {
        audioManager.playNewAppointment()
        toast(
          (t) => (
            <button
              type="button"
              className="flex items-center gap-3 text-start"
              onClick={() => {
                toast.dismiss(t.id)
                window.history.pushState({}, '', '/appointments')
                window.dispatchEvent(new PopStateEvent('popstate'))
              }}
            >
              <span aria-hidden="true" className="w-1 self-stretch rounded-full bg-amber-500" />
              <span>
                <span className="block font-bold text-xs text-white">{tx("حجز جديد وارد الآن")}</span>
                <span className="block text-[11px] text-slate-300">
                  {d.customer_name || tx("زبون")} • {String(d.appointment_time || '').slice(0, 5)}
                  {d.barber_name ? ` • ${d.barber_name}` : ''}
                </span>
              </span>
            </button>
          ),
          { id: `apt-${evt.record_id}`, duration: 7000, style: toastStyle('#3656bd') }
        )
      } else if (evt.action === 'updated' && d.status) {
        audioManager.playSubtleUpdate()
        toast.success(tx("موعد {0}: {1}", d.customer_name || '', STATUS_LABELS()[d.status] || d.status), {
          id: `apt-status-${evt.record_id}-${d.status}`,
          duration: 3500,
        })
      }
      return
    }

    if (evt.resource === 'transactions' && evt.action === 'created') {
      audioManager.playTransactionSuccess()
      const amount = Number(d.amount_collected ?? d.service_price_snapshot ?? 0).toFixed(3)
      toast(tx("{0} • {1} د.ت", d.service_name_snapshot || 'خدمة', amount), {
        id: `tx-${evt.record_id}`,
        duration: 4000,
        style: toastStyle('#2b8c55'),
      })
    }
  }, [])

  const handleEvent = useCallback((evt: RealtimeEvent) => {
    setLastEventTime(new Date())
    setEventCount((c) => c + 1)
    const keys = RESOURCE_QUERY_KEYS[evt.resource] || [[evt.resource], ['dashboard']]
    if (isAdmin) {
      scheduleInvalidate([
        ['admin-overview'],
        ['admin-accounts'],
        ['admin-sessions'],
        ['admin-activity'],
        ['admin-shops'],
        ['admin-data'],
        ...keys,
      ], 250)
    } else {
      scheduleInvalidate(keys)
    }

    // Legacy DOM events for components that fetch outside React Query.
    window.dispatchEvent(new CustomEvent('ajjem:realtime-change', { detail: { table: evt.resource, payload: evt } }))
    if (evt.resource === 'appointments') {
      window.dispatchEvent(new CustomEvent('ajjem:appointment-change', { detail: evt }))
    }
    if (!isAdmin) notify(evt)
  }, [isAdmin, notify, scheduleInvalidate])

  // ── Primary transport: Server-Sent Events from our own API ────────────────
  useEffect(() => {
    if (!userId || (!shopId && !isAdmin)) {
      setStatus('DISCONNECTED')
      return
    }

    const streamUrl = isAdmin ? `${API_BASE_URL}/realtime/admin-stream` : `${API_BASE_URL}/realtime/stream`
    const stream = new RealtimeStream({
      url: streamUrl,
      getHeaders: () => {
        const token = getAuthToken()
        return {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-client-id': CLIENT_ID,
        }
      },
      onMessage: (msg) => {
        if (msg.event === 'change' && msg.data) handleEvent(msg.data as RealtimeEvent)
        if (msg.event === 'shutdown' && msg.data?.reason === 'account_banned') {
          window.dispatchEvent(new CustomEvent('ajjem:account-banned', { detail: msg.data }))
        }
      },
      onStatus: (s, info) => {
        setStatus(mapStreamStatus(s))
        setRetryInMs(s === 'reconnecting' ? info?.retryInMs ?? null : null)
      },
      onReconnected: resyncEverything,
      onResync: resyncEverything,
      fatalStatuses: [401, 403],
      onFatal: (code) => {
        setStatus('ERROR')
        if (code === 401) window.dispatchEvent(new CustomEvent('ajjem:session-expired'))
      },
    })
    streamRef.current = stream
    stream.start()

    return () => {
      stream.stop()
      streamRef.current = null
      if (flushTimer.current) clearTimeout(flushTimer.current)
      flushTimer.current = null
      pendingKeys.current.clear()
    }
  }, [userId, shopId, isAdmin, handleEvent, resyncEverything])

  // ── Secondary transport: Supabase postgres_changes (optional) ─────────────
  // Catches writes that bypass the API (SQL console, cron jobs). Only cache
  // invalidation — no toasts — so it never duplicates notifications.
  useEffect(() => {
    if (!userId || !shopId || import.meta.env.VITE_ENABLE_SUPABASE_REALTIME !== 'true') return
    let cancelled = false
    let refreshTimer: ReturnType<typeof setInterval> | null = null

    ;(async () => {
      try {
        const { supabase } = await import('../lib/supabase')
        if (!supabase) return
        const { data } = await apiClient.post('/auth/realtime-token', undefined, { headers: { 'x-silent-errors': '1' } })
        if (cancelled) return
        await supabase.realtime.setAuth(data.token)
        const channel = supabase.channel(`ajjem-db-${shopId}`)
        ;['appointments', 'transactions', 'expenses', 'barbers', 'services', 'barber_payments'].forEach((table) => {
          channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `shop_id=eq.${shopId}` }, () => {
            const resource = table === 'barber_payments' ? 'settlements' : table
            scheduleInvalidate(RESOURCE_QUERY_KEYS[resource] || [[resource]], 400)
          })
        })
        channel.subscribe()
        supabaseChannelRef.current = channel
        refreshTimer = setInterval(async () => {
          try {
            const { data: fresh } = await apiClient.post('/auth/realtime-token', undefined, { headers: { 'x-silent-errors': '1' } })
            await supabase.realtime.setAuth(fresh.token)
          } catch { /* SSE remains the primary channel */ }
        }, 4 * 60 * 1000)
      } catch {
        /* Supabase realtime not configured — SSE covers everything that goes through the API. */
      }
    })()

    return () => {
      cancelled = true
      if (refreshTimer) clearInterval(refreshTimer)
      const channel = supabaseChannelRef.current
      supabaseChannelRef.current = null
      if (channel) {
        void import('../lib/supabase').then(({ supabase }) => supabase?.removeChannel(channel))
      }
    }
  }, [userId, shopId, scheduleInvalidate])

  const reconnect = useCallback(() => {
    streamRef.current?.reconnectNow()
  }, [])

  const value = useMemo(() => ({
    status, lastEventTime, eventCount, retryInMs, soundEnabled, toggleSound, reconnect,
  }), [status, lastEventTime, eventCount, retryInMs, soundEnabled, toggleSound, reconnect])

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext)
  if (!ctx) {
    throw new Error('useRealtime must be used within a RealtimeProvider')
  }
  return ctx
}
