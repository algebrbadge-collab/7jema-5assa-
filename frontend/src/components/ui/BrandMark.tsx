import { cn } from '../../lib/utils'

/**
 * The product logo: gold scissors and comb between barber poles.
 * Served from /logo.png (256px, transparent corners) so it stays crisp on
 * retina screens at every size used in the app.
 */
export function BrandMark({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-12 h-12' : 'w-9 h-9'
  return (
    <img
      src="/logo.png"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      decoding="async"
      draggable={false}
      className={cn('inline-block flex-shrink-0 select-none object-contain drop-shadow-sm', box, className)}
    />
  )
}
