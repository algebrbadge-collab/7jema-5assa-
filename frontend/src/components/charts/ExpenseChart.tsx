import React from 'react'
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import type { ExpenseBreakdown } from '../../types'

import { tx } from '../../i18n'
const COLORS = ['#cf3e2c', '#2a449f', '#3656bd', '#8150b6', '#237f97', '#2b8c55', '#237f97', '#9b6ecd']

interface ExpenseChartProps {
  data: ExpenseBreakdown[]
  loading?: boolean
}

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const item = payload[0]
    return (
      <div className="bg-ink-800 border border-ink-600 rounded-xl p-3 shadow-xl" style={{ direction: 'rtl' }}>
        <p className="text-sm font-bold text-white mb-1">{item.payload?.category_ar || item.payload?.name || tx("مصاريف")}</p>
        <p className="text-xs text-slate-300">{Number(item.value || 0).toFixed(3)} {tx("د.ت")}</p>
        <p className="text-xs text-slate-400">{Number(item.payload?.percentage || 0).toFixed(1)}%</p>
      </div>
    )
  }
  return null
}

const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
  if (percent < 0.05) return null
  const RADIAN = Math.PI / 180
  const radius = innerRadius + (outerRadius - innerRadius) * 0.6
  const x = cx + radius * Math.cos(-midAngle * RADIAN)
  const y = cy + radius * Math.sin(-midAngle * RADIAN)
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight="bold">
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  )
}

export const ExpenseChart: React.FC<ExpenseChartProps> = ({ data, loading }) => {
  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="w-40 h-40 rounded-full border-8 border-slate-700 animate-pulse" />
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center gap-2">
        <span aria-hidden="true" className="block w-12 ledger-rule" />
        <p className="text-slate-500 text-sm">{tx("لا توجد مصاريف للفترة المختارة")}</p>
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          labelLine={false}
          label={renderCustomLabel}
          outerRadius={100}
          innerRadius={45}
          dataKey="total"
          nameKey="category_ar"
          strokeWidth={2}
          stroke="#ffffff"
        >
          {data.map((_, index) => (
            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend
          formatter={(value) => <span style={{ color: '#7a766e', fontSize: 11 }}>{value}</span>}
          iconType="circle"
          iconSize={8}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}
