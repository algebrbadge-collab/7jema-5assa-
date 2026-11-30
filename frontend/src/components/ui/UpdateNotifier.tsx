import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import toast from 'react-hot-toast'
import { tx } from '../../i18n'

/**
 * Keeps long-open tabs on the latest deployment.
 *
 * A single-page app keeps running the JavaScript it loaded until the page is
 * reloaded, so a tab opened before a deploy keeps calling old code. This
 * compares the entry bundle of the live index.html with the one running now:
 *  - on tab focus / visibility and every 5 minutes, it fetches "/" (no cache)
 *  - when a new build is found it shows a "reload" prompt, and switches
 *    automatically on the next route change (never mid-form)
 *  - if a lazy page chunk fails to load (stale tab), it reloads once
 */
const ENTRY_RE = /\/assets\/index-[\w-]+\.js/

function currentEntry(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')
  return script?.getAttribute('src')?.match(ENTRY_RE)?.[0] ?? null
}

async function liveEntry(): Promise<string | null> {
  try {
    const res = await fetch(`/?v=${Date.now()}`, { cache: 'no-store', headers: { Accept: 'text/html' } })
    if (!res.ok) return null
    return (await res.text()).match(ENTRY_RE)?.[0] ?? null
  } catch {
    return null
  }
}

export function UpdateNotifier() {
  const location = useLocation()
  const updateReady = useRef(false)
  const running = useRef<string | null>(null)
  const firstPath = useRef(location.pathname)

  // Detect new deployments (production builds only)
  useEffect(() => {
    if (import.meta.env.DEV) return
    running.current = currentEntry()
    if (!running.current) return

    let busy = false
    const check = async () => {
      if (busy || updateReady.current || document.visibilityState !== 'visible') return
      busy = true
      const live = await liveEntry()
      busy = false
      if (live && running.current && live !== running.current) {
        updateReady.current = true
        toast(
          (t) => (
            <span className="flex items-center gap-3">
              <span className="text-sm">{tx('يتوفر إصدار جديد من التطبيق')}</span>
              <button
                type="button"
                className="btn-primary py-1.5 px-3 text-xs"
                onClick={() => { toast.dismiss(t.id); window.location.reload() }}
              >
                {tx('تحديث الآن')}
              </button>
            </span>
          ),
          { id: 'app-update', duration: Infinity }
        )
      }
    }

    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    const timer = setInterval(check, 5 * 60 * 1000)
    void check()

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      clearInterval(timer)
    }
  }, [])

  // Apply a pending update on navigation, when no form is in progress
  useEffect(() => {
    if (location.pathname === firstPath.current) return
    firstPath.current = location.pathname
    if (updateReady.current) window.location.reload()
  }, [location.pathname])

  // Stale tab tried to load a chunk from an older/newer build → reload once
  useEffect(() => {
    const onError = (event: PromiseRejectionEvent | ErrorEvent) => {
      const message = String((event as PromiseRejectionEvent).reason?.message ?? (event as ErrorEvent).message ?? '')
      if (/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(message)) {
        const key = 'ajjem_chunk_reload'
        if (sessionStorage.getItem(key) !== location.pathname) {
          sessionStorage.setItem(key, location.pathname)
          window.location.reload()
        }
      }
    }
    window.addEventListener('unhandledrejection', onError)
    window.addEventListener('error', onError)
    return () => {
      window.removeEventListener('unhandledrejection', onError)
      window.removeEventListener('error', onError)
    }
  }, [location.pathname])

  return null
}
