import { Scissors } from 'lucide-react'
import { cn } from '../../lib/utils'

/**
 * The app's mark: a brass scissors on an ink tile, finished with a thin
 * barber-pole stripe along the bottom edge.
 */
export function BrandMark({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-9 h-9'
  const icon = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-6 h-6' : 'w-[18px] h-[18px]'
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex items-center justify-center flex-shrink-0 overflow-hidden rounded-lg border border-ink-500 bg-ink-800 text-amber-400',
        box,
        className
      )}
    >
      <Scissors className={cn(icon, '-rotate-45')} strokeWidth={1.75} />
      <span className="pole-stripe absolute bottom-0 inset-x-0 h-[3px]" />
    </span>
  )
}
