import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { tx } from '../../i18n'
import { cn } from '../../lib/utils'
import { APP_TOUR_ID, getAppTour, getPageTour, isInAppPath, type TourDef, type TourRole, type TourStep } from './tours'

/**
 * Guided tour: a spotlight on the element being explained plus a popover with
 * the explanation, step counter, Back / Next / Skip. Tours run once per user
 * (version-keyed, so every existing user sees v1) and can be replayed from the
 * help button. Text goes through tx(), so it follows the selected language.
 */

const TOUR_VERSION = 'v1'
const doneKey = (userId: string, tourId: string) => `ajjem_tour_${TOUR_VERSION}:${userId}:${tourId}`
const isDone = (userId: string, tourId: string) => {
  try { return localStorage.getItem(doneKey(userId, tourId)) === '1' } catch { return true }
}
const markDone = (userId: string, tourId: string) => {
  try { localStorage.setItem(doneKey(userId, tourId), '1') } catch { /* private mode */ }
}

interface TourContextValue {
  startPageTour: () => void
  startFullTour: () => void
  hasPageTour: boolean
  active: boolean
}
const TourContext = createContext<TourContextValue | null>(null)

export function useTour() {
  const ctx = useContext(TourContext)
  if (!ctx) throw new Error('useTour must be used within TourProvider')
  return ctx
}

const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 768

function visibleTarget(target?: string | string[]): HTMLElement | null {
  if (!target) return null
  for (const id of Array.isArray(target) ? target : [target]) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)
    for (const el of Array.from(nodes)) {
      const r = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      if (r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none') return el
    }
  }
  return null
}

function stepsFor(def: TourDef, role: TourRole): TourStep[] {
  const mobile = isMobile()
  return def.steps().filter((s) => {
    if (s.roles && !s.roles.includes(role)) return false
    if (s.device === 'mobile' && !mobile) return false
    if (s.device === 'desktop' && mobile) return false
    // Optional steps are skipped when their element isn't on screen
    if (s.optional && !visibleTarget(s.target)) return false
    return true
  })
}

const anotherDialogOpen = () =>
  Boolean(document.querySelector('[role="dialog"]:not([data-tour-popover]), [role="alertdialog"]'))

export function TourProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { user, loading, actingAs } = useAuth()
  const role: TourRole = (user?.role as TourRole) || 'guest'
  const userKey = user?.id || 'guest'

  const [queue, setQueue] = useState<TourDef[]>([])
  const [steps, setSteps] = useState<TourStep[]>([])
  const [index, setIndex] = useState(0)
  const current = queue[0]
  const active = Boolean(current && steps.length)

  const pageTour = useMemo(() => getPageTour(location.pathname, role), [location.pathname, role])

  const begin = useCallback((tours: TourDef[]) => {
    const runnable = tours.filter(Boolean)
    if (!runnable.length) return
    setQueue(runnable)
    setIndex(0)
  }, [])

  // Resolve steps when the tour at the head of the queue changes
  useEffect(() => {
    if (!current) { setSteps([]); return }
    const s = stepsFor(current, role)
    if (!s.length) { setQueue((q) => q.slice(1)); return }
    setSteps(s)
    setIndex(0)
  }, [current, role])

  // Auto-start: app tour once, then each page's tour once
  useEffect(() => {
    // A Super Admin controlling a shop doesn't need the owner onboarding tours.
    if (loading || active || actingAs) return
    const inApp = isInAppPath(location.pathname)
    const pending: TourDef[] = []
    if (inApp && user && !isDone(userKey, APP_TOUR_ID)) pending.push(getAppTour())
    if (pageTour && !isDone(userKey, pageTour.id)) pending.push(pageTour)
    if (!pending.length) return
    // let the page render (lazy chunks, data) before measuring
    const timer = setTimeout(() => {
      if (!anotherDialogOpen()) begin(pending)
    }, 1200)
    return () => clearTimeout(timer)
  }, [location.pathname, loading, user, userKey, pageTour, active, begin, actingAs])

  // Stop a running tour if the user navigates elsewhere
  const pathRef = useRef(location.pathname)
  useEffect(() => {
    if (pathRef.current !== location.pathname) {
      pathRef.current = location.pathname
      setQueue([])
    }
  }, [location.pathname])

  const finishCurrent = useCallback(() => {
    if (current) markDone(userKey, current.id)
    setQueue((q) => q.slice(1))
  }, [current, userKey])

  const skipAll = useCallback(() => {
    queue.forEach((t) => markDone(userKey, t.id))
    setQueue([])
  }, [queue, userKey])

  const next = useCallback(() => {
    if (index < steps.length - 1) setIndex((i) => i + 1)
    else finishCurrent()
  }, [index, steps.length, finishCurrent])
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])

  const value = useMemo<TourContextValue>(() => ({
    startPageTour: () => begin(pageTour ? [pageTour] : [getAppTour()]),
    startFullTour: () => begin([getAppTour(), ...(pageTour ? [pageTour] : [])].filter((t) => isInAppPath(location.pathname) || t.id !== APP_TOUR_ID)),
    hasPageTour: Boolean(pageTour),
    active,
  }), [begin, pageTour, active, location.pathname])

  return (
    <TourContext.Provider value={value}>
      {children}
      {active && current && (
        <TourOverlay
          key={`${current.id}-${index}`}
          step={steps[index]}
          index={index}
          total={steps.length}
          tourTitle={current.title()}
          onNext={next}
          onBack={back}
          onSkip={skipAll}
        />
      )}
    </TourContext.Provider>
  )
}

interface OverlayProps {
  step: TourStep
  index: number
  total: number
  tourTitle: string
  onNext: () => void
  onBack: () => void
  onSkip: () => void
}

const PAD = 6
const GAP = 14

function TourOverlay({ step, index, total, tourTitle, onNext, onBack, onSkip }: OverlayProps) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const rtl = document.documentElement.dir === 'rtl'
  const last = index === total - 1

  // Bring the target into view, then keep tracking it
  useEffect(() => {
    const el = visibleTarget(step.target)
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const t = visibleTarget(step.target)
        setRect(t ? t.getBoundingClientRect() : null)
      })
    }
    measure()
    const settle = setTimeout(measure, 450) // after smooth scroll
    const poll = setInterval(measure, 600)  // late layout shifts (data loading)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(settle)
      clearInterval(poll)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [step])

  // Position the popover next to the target (or centred when there is none)
  useLayoutEffect(() => {
    const pop = popRef.current
    if (!pop) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const width = Math.min(360, vw - 24)
    const h = pop.offsetHeight || 220
    if (!rect) {
      setPos({ top: Math.max(12, (vh - h) / 2), left: (vw - width) / 2, width })
      return
    }
    const below = rect.bottom + PAD + GAP
    const above = rect.top - PAD - GAP - h
    let top: number
    if (below + h <= vh - 12) top = below
    else if (above >= 12) top = above
    else top = Math.max(12, vh - h - 12) // tall target: dock at the bottom
    const center = rect.left + rect.width / 2
    const left = Math.min(Math.max(12, center - width / 2), vw - width - 12)
    setPos({ top, left, width })
  }, [rect, step])

  useEffect(() => { nextRef.current?.focus({ preventScroll: true }) }, [step])

  // Keyboard: Esc skips; arrows follow reading direction
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onSkip() }
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
      const backward = rtl ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === forward) { e.preventDefault(); onNext() }
      if (e.key === backward && index > 0) { e.preventDefault(); onBack() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext, onBack, onSkip, index, rtl])

  const progress = Math.round(((index + 1) / total) * 100)

  return createPortal(
    <div className="fixed inset-0 z-[90]" aria-live="polite">
      {/* Dimmed backdrop with a spotlight cut-out around the target */}
      {rect ? (
        <div
          className="absolute rounded-xl ring-2 ring-amber-500 transition-all duration-300 ease-out pointer-events-none"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(20, 20, 18, 0.58)',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-[#141412]/60 animate-overlay-in" />
      )}
      {/* Click-catcher: the tour is modal */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      <div
        ref={popRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        data-tour-popover=""
        className="absolute rounded-2xl border border-ink-600 bg-ink-800 shadow-2xl animate-scale-in overflow-hidden"
        style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { visibility: 'hidden', top: 0, left: 0 }}
      >
        <div className="h-1 bg-ink-700">
          <div className="h-full bg-amber-500 transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3 mb-2">
            <p className="eyebrow">{tourTitle} · {tx('الخطوة {0} من {1}', index + 1, total)}</p>
            <button type="button" onClick={onSkip} className="icon-btn -mt-2 -me-2 w-8 h-8" aria-label={tx('إنهاء الشرح')}>
              <X className="w-4 h-4" />
            </button>
          </div>
          <h3 id="tour-title" className="text-base font-bold text-white mb-1.5">{step.title}</h3>
          <p id="tour-body" className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{step.body}</p>

          <div className="mt-4 flex items-center justify-between gap-2">
            <button type="button" onClick={onSkip} className="text-xs text-slate-500 hover:text-white px-1 py-1.5">
              {tx('تخطي الشرح')}
            </button>
            <div className="flex items-center gap-2">
              {index > 0 && (
                <button type="button" onClick={onBack} className="btn-secondary py-2 px-3 text-xs">
                  {tx('السابق')}
                </button>
              )}
              <button ref={nextRef} type="button" onClick={onNext} className={cn('btn-primary py-2 px-4 text-xs')}>
                {last ? tx('فهمت') : tx('التالي')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
