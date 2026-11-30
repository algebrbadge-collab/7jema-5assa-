import React from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import type { RevenueDataPoint } from '../../types'

import { tx } from '../../i18n'
interface RevenueChartProps {
  data: RevenueDataPoint[]
  loading?: boolean
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-ink-800 border border-ink-600 rounded-xl p-3 shadow-xl" style={{ direction: 'rtl' }}>
        <p className="text-xs text-slate-400 mb-2 font-medium">{label}</p>
        {payload.map((entry: any, i: number) => (
          <p key={i} className="text-xs" style={{ color: entry.color }}>
            {entry.name}: <span className="font-bold">{Number(entry.value || 0).toFixed(3)} {tx("د.ت")}</span>
          </p>
        ))}
      </div>
    )
  }
  return null
}

export const RevenueChart: React.FC<RevenueChartProps> = ({ data, loading }) => {
  if (loading) {
    return (
      <div className="h-64 bg-ink-800 rounded-xl border border-ink-600 flex items-center justify-center">
        <div className="flex gap-2 items-end">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="bg-slate-700 rounded-t animate-pulse"
              style={{ width: 24, height: 40 + (i * 20) % 80 }}
            />
          ))}
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="h-64 bg-ink-800 rounded-xl border border-ink-600 flex flex-col items-center justify-center gap-2">
        <span aria-hidden="true" className="block w-12 ledger-rule" />
        <p className="text-slate-500 text-sm">{tx("لا توجد بيانات للفترة المختارة")}</p>
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2b8c55" stopOpacity={0.9} />
            <stop offset="100%" stopColor="#2b8c55" stopOpacity={0.4} />
          </linearGradient>
          <linearGradient id="commissionGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#237f97" stopOpacity={0.9} />
            <stop offset="100%" stopColor="#237f97" stopOpacity={0.4} />
          </linearGradient>
          <linearGradient id="shopGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8150b6" stopOpacity={0.9} />
            <stop offset="100%" stopColor="#8150b6" stopOpacity={0.4} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d9" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: '#7a766e', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: '#7a766e', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v.toFixed(0)}`}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(20,20,18,0.04)' }} />
        <Legend
          formatter={(value) => {
            const map: Record<string, string> = {
              revenue: tx("الإيرادات"),
              commission_amount: tx("العمولات"),
              shop_share: tx("نصيب الحانوت"),
            }
            return <span style={{ color: '#7a766e', fontSize: 12 }}>{map[value] || value}</span>
          }}
        />
        <Bar dataKey="revenue" name="revenue" fill="url(#revenueGrad)" radius={[4, 4, 0, 0]} maxBarSize={40} />
        <Bar dataKey="commission" name="commission_amount" fill="url(#commissionGrad)" radius={[4, 4, 0, 0]} maxBarSize={40} />
        <Bar dataKey="shop_share" name="shop_share" fill="url(#shopGrad)" radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  )
}
