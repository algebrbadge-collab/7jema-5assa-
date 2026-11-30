import React from 'react'
import { cn } from '../../lib/utils'
import { TrendingUp, TrendingDown } from 'lucide-react'

interface StatCardProps {
  label: string
  value: string
  icon: React.ReactNode
  color: 'green' | 'blue' | 'purple' | 'amber' | 'red' | 'gray' | 'cyan'
  change?: number
  changeLabel?: string
  loading?: boolean
  subtitle?: string
}

// Each tone is a small tick + figure color, never a whole tinted card.
const colorMap = {
  green: { tick: 'bg-emerald-500', value: 'text-emerald-300' },
  blue: { tick: 'bg-blue-600', value: 'text-slate-100' },
  purple: { tick: 'bg-purple-600', value: 'text-slate-100' },
  amber: { tick: 'bg-amber-500', value: 'text-amber-300' },
  red: { tick: 'bg-red-500', value: 'text-red-300' },
  gray: { tick: 'bg-slate-500', value: 'text-slate-100' },
  cyan: { tick: 'bg-cyan-600', value: 'text-slate-100' },
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon,
  color,
  change,
  changeLabel,
  loading = false,
  subtitle,
}) => {
  const colors = colorMap[color]

  if (loading) {
    return (
      <div className="stat-card" aria-busy="true">
        <div className="skeleton h-3 w-24 mb-4" />
        <div className="skeleton h-7 w-32 mb-3" />
        <div className="skeleton h-3 w-16" />
      </div>
    )
  }

  return (
    <div className="stat-card group">
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="flex items-center gap-2 text-xs text-slate-400 font-medium leading-tight">
          <span aria-hidden="true" className={cn('w-1.5 h-1.5 rounded-sm flex-shrink-0', colors.tick)} />
          {label}
        </p>
        <span className="text-slate-600 group-hover:text-slate-400 transition-colors [&>svg]:w-4 [&>svg]:h-4 flex-shrink-0">
          {icon}
        </span>
      </div>
      <p className={cn('num text-[1.6rem] font-medium leading-none tracking-tight', colors.value)}>
        {value}
      </p>
      {(subtitle || change !== undefined) && (
        <div className="ledger-rule mt-4 pt-3 flex items-center justify-between gap-2 text-xs">
          {subtitle && <span className="text-slate-500 leading-tight truncate">{subtitle}</span>}
          {change !== undefined && (
            <span className={cn('num flex items-center gap-1 font-medium', change >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {change >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {Math.abs(change).toFixed(1)}%
              {changeLabel && <span className="text-slate-500 font-sans">{changeLabel}</span>}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
