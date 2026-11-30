import React from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

import { tx } from '../../i18n'
interface CommissionData {
  name: string
  earned: number
  paid: number
  outstanding: number
}

interface CommissionChartProps {
  data: CommissionData[]
  loading?: boolean
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-ink-800 border border-ink-600 rounded-xl p-3 shadow-xl" style={{ direction: 'rtl' }}>
        <p className="text-xs text-slate-400 mb-2 font-bold">{label}</p>
        {payload.map((entry: any, i: number) => (
          <p key={i} className="text-xs" style={{ color: entry.color }}>
            {entry.name}: <span className="font-bold">{entry.value.toFixed(3)} {tx("د.ت")}</span>
          </p>
        ))}
      </div>
    )
  }
  return null
}

export const CommissionChart: React.FC<CommissionChartProps> = ({ data, loading }) => {
  if (loading) {
    return <div className="h-48 bg-slate-800 rounded-xl animate-pulse" />
  }

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 10, left: 60, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e1d9" horizontal={false} />
        <XAxis type="number" tick={{ fill: '#7a766e', fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={{ fill: '#7a766e', fontSize: 11 }} axisLine={false} tickLine={false} width={55} />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(20,20,18,0.04)' }} />
        <Bar dataKey="earned" name={tx("المكتسب")} fill="#237f97" radius={[0, 4, 4, 0]} maxBarSize={16} />
        <Bar dataKey="paid" name={tx("المدفوع")} fill="#2b8c55" radius={[0, 4, 4, 0]} maxBarSize={16} />
        <Bar dataKey="outstanding" name={tx("المستحق")} fill="#cf3e2c" radius={[0, 4, 4, 0]} maxBarSize={16} />
      </BarChart>
    </ResponsiveContainer>
  )
}
