import React from 'react'
import { cn } from '../../lib/utils'

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info' | 'gray' | 'purple' | 'blue' | 'amber' | 'neutral' | 'emerald' | 'red'

interface BadgeProps {
  variant?: BadgeVariant
  children: React.ReactNode
  className?: string
}

const variantMap: Record<BadgeVariant, string> = {
  success: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
  danger: 'bg-red-500/15 text-red-400 border border-red-500/30',
  red: 'bg-red-500/15 text-red-400 border border-red-500/30',
  warning: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  amber: 'bg-amber-500/15 text-amber-400 border border-amber-500/30',
  info: 'bg-blue-500/15 text-blue-400 border border-blue-500/30',
  blue: 'bg-blue-500/15 text-blue-400 border border-blue-500/30',
  gray: 'bg-slate-500/15 text-slate-400 border border-slate-500/30',
  neutral: 'bg-slate-500/15 text-slate-400 border border-slate-500/30',
  purple: 'bg-purple-500/15 text-purple-400 border border-purple-500/30',
}

export const Badge: React.FC<BadgeProps> = ({ variant = 'info', children, className }) => {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
        variantMap[variant] || variantMap.info,
        className
      )}
    >
      {children}
    </span>
  )
}
