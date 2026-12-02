import { useEffect, useRef, useState } from 'react'
import { HelpCircle, MousePointerClick, Map } from 'lucide-react'
import { tx } from '../../i18n'
import { cn } from '../../lib/utils'
import { useTour } from './TourProvider'

/**
 * "?" button: replay the guide for the current page, or the full app tour.
 * `compact` renders a single button that just explains the current page
 * (used on the public booking page).
 */
export function HelpMenu({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { startPageTour, startFullTour, hasPageTour } = useTour()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  if (compact) {
    return (
      <button
        type="button"
        data-tour="help-button"
        onClick={startPageTour}
        className={cn('icon-btn', className)}
        title={tx('شرح هذه الصفحة')}
        aria-label={tx('شرح هذه الصفحة')}
      >
        <HelpCircle className="w-4 h-4" />
      </button>
    )
  }

  const run = (fn: () => void) => { setOpen(false); fn() }

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        data-tour="help-button"
        onClick={() => setOpen((o) => !o)}
        className={cn('icon-btn', open && 'text-amber-300 bg-amber-500/10 border-amber-500/20')}
        title={tx('مساعدة وشرح الواجهة')}
        aria-label={tx('مساعدة وشرح الواجهة')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <HelpCircle className="w-4 h-4" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute end-0 top-full mt-2 w-64 rounded-xl border border-ink-600 bg-ink-800 shadow-xl p-1.5 z-50 animate-scale-in"
        >
          {hasPageTour && (
            <button type="button" role="menuitem" onClick={() => run(startPageTour)} className="w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-start hover:bg-ink-700">
              <MousePointerClick className="w-4 h-4 mt-0.5 text-amber-400 flex-shrink-0" />
              <span>
                <span className="block text-sm font-semibold text-white">{tx('شرح هذه الصفحة')}</span>
                <span className="block text-xs text-slate-400">{tx('خطوة بخطوة، زراً بزر')}</span>
              </span>
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => run(startFullTour)} className="w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-start hover:bg-ink-700">
            <Map className="w-4 h-4 mt-0.5 text-amber-400 flex-shrink-0" />
            <span>
              <span className="block text-sm font-semibold text-white">{tx('جولة كاملة في التطبيق')}</span>
              <span className="block text-xs text-slate-400">{tx('القوائم، الاتصال المباشر، اللغة، ثم هذه الصفحة')}</span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
