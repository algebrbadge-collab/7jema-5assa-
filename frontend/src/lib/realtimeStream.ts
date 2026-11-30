/**
 * Resilient Server-Sent Events client built on fetch streaming.
 *
 * Why not EventSource? EventSource cannot send an Authorization header, and we
 * never want the session token in a URL. This client adds what production
 * realtime needs on top of SSE:
 *  - exponential backoff with jitter on any failure
 *  - heartbeat watchdog (detects half-open connections that never error)
 *  - Last-Event-ID resume so missed events are replayed by the server
 *  - instant reconnect when the network comes back or the tab becomes visible
 */

export type StreamStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'offline' | 'closed'

export interface StreamMessage {
  event: string
  data: any
  id?: string
}

export interface RealtimeStreamOptions {
  url: string
  getHeaders?: () => Record<string, string>
  onMessage: (msg: StreamMessage) => void
  onStatus?: (status: StreamStatus, info?: { attempt: number; retryInMs?: number; error?: string }) => void
  /** Called when the server says the client must refetch everything (missed too much). */
  onResync?: (reason: string) => void
  /** Called after a reconnect (not the first connect) so caches can catch up. */
  onReconnected?: () => void
  /** Stop retrying for these HTTP statuses (e.g. 401/403). */
  fatalStatuses?: number[]
  onFatal?: (status: number) => void
}

const MIN_BACKOFF = 1000
const MAX_BACKOFF = 30000
const DEFAULT_HEARTBEAT = 15000

export class RealtimeStream {
  private opts: RealtimeStreamOptions
  private controller: AbortController | null = null
  private status: StreamStatus = 'idle'
  private attempt = 0
  private lastEventId: string | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private watchdog: ReturnType<typeof setTimeout> | null = null
  private heartbeatMs = DEFAULT_HEARTBEAT
  private stopped = true
  private hasConnectedOnce = false

  constructor(opts: RealtimeStreamOptions) {
    this.opts = opts
  }

  start() {
    if (!this.stopped) return
    this.stopped = false
    window.addEventListener('online', this.handleOnline)
    window.addEventListener('offline', this.handleOffline)
    document.addEventListener('visibilitychange', this.handleVisibility)
    void this.connect()
  }

  stop() {
    this.stopped = true
    window.removeEventListener('online', this.handleOnline)
    window.removeEventListener('offline', this.handleOffline)
    document.removeEventListener('visibilitychange', this.handleVisibility)
    this.clearTimers()
    this.controller?.abort()
    this.controller = null
    this.setStatus('closed')
  }

  /** Force an immediate reconnect, skipping any pending backoff. */
  reconnectNow() {
    if (this.stopped) return
    this.attempt = 0
    this.clearTimers()
    this.controller?.abort()
    void this.connect()
  }

  private handleOnline = () => this.reconnectNow()

  private handleOffline = () => {
    this.controller?.abort()
    this.clearTimers()
    this.setStatus('offline')
  }

  private handleVisibility = () => {
    if (document.visibilityState === 'visible' && this.status !== 'open' && this.status !== 'connecting') {
      this.reconnectNow()
    }
  }

  private setStatus(status: StreamStatus, info?: { attempt: number; retryInMs?: number; error?: string }) {
    this.status = status
    this.opts.onStatus?.(status, info ?? { attempt: this.attempt })
  }

  private clearTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    if (this.watchdog) clearTimeout(this.watchdog)
    this.retryTimer = null
    this.watchdog = null
  }

  private armWatchdog() {
    if (this.watchdog) clearTimeout(this.watchdog)
    // Allow ~3 missed heartbeats before declaring the connection dead.
    this.watchdog = setTimeout(() => {
      this.controller?.abort()
      this.scheduleRetry('heartbeat timeout')
    }, this.heartbeatMs * 3)
  }

  private scheduleRetry(error?: string) {
    if (this.stopped) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setStatus('offline')
      return
    }
    if (this.retryTimer) return
    this.attempt += 1
    const base = Math.min(MAX_BACKOFF, MIN_BACKOFF * 2 ** Math.min(this.attempt - 1, 5))
    const delay = Math.round(base / 2 + Math.random() * base / 2)
    this.setStatus('reconnecting', { attempt: this.attempt, retryInMs: delay, error })
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      void this.connect()
    }, delay)
  }

  private async connect() {
    if (this.stopped) return
    this.clearTimers()
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller
    this.setStatus(this.hasConnectedOnce ? 'reconnecting' : 'connecting')

    try {
      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
        ...(this.opts.getHeaders?.() ?? {}),
      }
      if (this.lastEventId) headers['Last-Event-ID'] = this.lastEventId

      const res = await fetch(this.opts.url, {
        method: 'GET',
        headers,
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'omit',
      })

      if (!res.ok || !res.body) {
        if (this.opts.fatalStatuses?.includes(res.status)) {
          this.stopped = true
          this.setStatus('closed', { attempt: this.attempt, error: `HTTP ${res.status}` })
          this.opts.onFatal?.(res.status)
          return
        }
        throw new Error(`HTTP ${res.status}`)
      }

      const wasReconnect = this.hasConnectedOnce
      this.hasConnectedOnce = true
      this.attempt = 0
      this.setStatus('open')
      this.armWatchdog()
      if (wasReconnect) this.opts.onReconnected?.()

      await this.readStream(res.body, controller.signal)
      // Server closed the stream gracefully (deploy / restart) → reconnect.
      if (!controller.signal.aborted) this.scheduleRetry('stream ended')
    } catch (err: any) {
      if (controller.signal.aborted && this.stopped) return
      if (controller !== this.controller) return // superseded by a newer connection
      this.scheduleRetry(err?.message || 'network error')
    }
  }

  private async readStream(body: ReadableStream<Uint8Array>, signal: AbortSignal) {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    try {
      while (!signal.aborted) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        buffer = buffer.replace(/\r\n/g, '\n')

        let sep: number
        while ((sep = buffer.indexOf('\n\n')) !== -1) {
          const raw = buffer.slice(0, sep)
          buffer = buffer.slice(sep + 2)
          this.handleFrame(raw)
        }
      }
    } finally {
      reader.releaseLock?.()
    }
  }

  private handleFrame(raw: string) {
    this.armWatchdog()
    let event = 'message'
    let id: string | undefined
    const dataLines: string[] = []

    for (const line of raw.split('\n')) {
      if (!line || line.startsWith(':')) continue
      const idx = line.indexOf(':')
      const field = idx === -1 ? line : line.slice(0, idx)
      const value = idx === -1 ? '' : line.slice(idx + 1).replace(/^ /, '')
      if (field === 'event') event = value
      else if (field === 'data') dataLines.push(value)
      else if (field === 'id') id = value
    }

    if (id) this.lastEventId = id
    if (!dataLines.length) return

    let data: any = dataLines.join('\n')
    try { data = JSON.parse(data) } catch { /* plain text payload */ }

    if (event === 'hello' && data?.heartbeat_ms) {
      this.heartbeatMs = Number(data.heartbeat_ms) || DEFAULT_HEARTBEAT
      this.armWatchdog()
    }
    if (event === 'resync') {
      this.opts.onResync?.(data?.reason || 'resync')
      return
    }
    if (event === 'shutdown') {
      // Server is restarting; reconnect quickly and resync.
      this.controller?.abort()
      this.attempt = 0
      this.scheduleRetry('server restarting')
      return
    }
    if (event === 'ping') return

    this.opts.onMessage({ event, data, id })
  }
}
