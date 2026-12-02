import React, { useState } from 'react'
import {
  Printer, Download, TrendingUp, Users, Scissors, Wallet, ArrowDownLeft,
  ArrowUpRight, ShieldCheck, CheckCircle2
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import apiClient from '../api/client'
import { StatCard } from '../components/ui/StatCard'
import { Badge } from '../components/ui/Badge'
import { formatTND, formatDate, cn } from '../lib/utils'

import { tx } from '../i18n'
export const Reports: React.FC = () => {
  const [reportType, setReportType] = useState<'pnl' | 'cashflow'>('pnl')

  // Date bounds
  const now = new Date()
  const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
  const defaultTo = new Date().toISOString().slice(0, 10)
  const [fromDate, setFromDate] = useState(defaultFrom)
  const [toDate, setToDate] = useState(defaultTo)

  // Fetch report data
  const { data: pnlData, isLoading: pnlLoading } = useQuery({
    queryKey: ['report-pnl', fromDate, toDate],
    queryFn: async () => {
      const { data } = await apiClient.get('/reports/profit-loss', {
        params: { from: `${fromDate}T00:00:00Z`, to: `${toDate}T23:59:59Z` }
      })
      return data
    }
  })

  const { data: cashFlowData, isLoading: cfLoading } = useQuery({
    queryKey: ['report-cashflow', fromDate, toDate],
    queryFn: async () => {
      const { data } = await apiClient.get('/reports/cash-flow', {
        params: { from: `${fromDate}T00:00:00Z`, to: `${toDate}T23:59:59Z` }
      })
      return data
    }
  })

  const handlePrint = () => {
    window.print()
  }

  const exportCSV = () => {
    let rows: string[][] = []
    if (reportType === 'pnl') {
      rows = [
        [tx("تقرير الأرباح والخسائر - صالون Barber Craft"), ''],
        [tx("الفترة من:"), fromDate, tx("إلى:"), toDate],
        ['', ''],
        [tx("البند"), tx("المبلغ بالدينار التونسي")],
        [tx("إجمالي الإيرادات المكتسبة (Total Haircut Revenue)"), `${pnlData?.total_revenue || 0}`],
        [tx("إجمالي عمولات الحلاقين المكتسبة (Barber Commissions)"), `${pnlData?.total_commission || 0}`],
        [tx("نصيب الحانوت الإجمالي (Shop Gross Share)"), `${pnlData?.shop_gross_share || 0}`],
        [tx("إجمالي المصاريف التشغيلية (Operating Expenses)"), `${pnlData?.total_expenses || 0}`],
        [tx("صافي الربح التشغيلي (Net Operating Profit)"), `${pnlData?.net_operating_profit || 0}`],
      ]
    } else {
      rows = [
        [tx("تقرير التدفق النقدي الفعلي - صالون Barber Craft"), ''],
        [tx("الفترة من:"), fromDate, tx("إلى:"), toDate],
        ['', ''],
        [tx("البند"), tx("المبلغ بالدينار التونسي")],
        [tx("الأموال المحصلة فعلياً من الزبائن (Cash In)"), `${cashFlowData?.cash_in?.total_collected || 0}`],
        [tx("المدفوعات الفعلية للحلاقين (Barber Payouts)"), `${cashFlowData?.cash_out?.barber_payments || 0}`],
        [tx("المصاريف المسددة فعلياً (Paid Expenses)"), `${cashFlowData?.cash_out?.expenses_paid || 0}`],
        [tx("صافي الحركة النقدية (Net Cash Flow)"), `${cashFlowData?.net_cash_flow || 0}`],
      ]
    }

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + rows.map(e => e.join(',')).join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `barbercraft-report-${reportType}-${fromDate}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div data-tour="page-header" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white">{tx("التقارير المالية والمحاسبية")}</h1>
            <Badge variant="amber">{tx("الفصل الصارم: الأرباح vs السيولة")}</Badge>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            {tx("قوائم الدخل والتدفقات النقدية وفقاً للمعايير المحاسبية التونسية بالمليم")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button data-tour="report-export"
            onClick={exportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tx("تصدير Excel (CSV)")}</span>
          </button>
          <button data-tour="report-print"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 text-gray-950 font-bold text-xs hover:brightness-110 shadow-lg transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{tx("طباعة التقرير")}</span>
          </button>
        </div>
      </div>

      {/* Report Switcher & Date Controls */}
      <div className="p-4 rounded-xl bg-ink-800 border border-ink-600 flex items-center justify-between flex-wrap gap-4">
        {/* Toggle P&L vs Cash Flow */}
        <div data-tour="report-switch" className="flex gap-1 p-1 bg-slate-900 rounded-xl border border-slate-700 text-xs">
          <button
            onClick={() => setReportType('pnl')}
            className={cn(
              'px-4 py-2 rounded-lg font-bold transition flex items-center gap-2',
              reportType === 'pnl' ? 'bg-amber-500 text-gray-950' : 'text-slate-400 hover:text-white'
            )}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{tx("قائمة الأرباح والخسائر (P&L)")}</span>
          </button>
          <button
            onClick={() => setReportType('cashflow')}
            className={cn(
              'px-4 py-2 rounded-lg font-bold transition flex items-center gap-2',
              reportType === 'cashflow' ? 'bg-emerald-500 text-gray-950' : 'text-slate-400 hover:text-white'
            )}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>{tx("جدول التدفق النقدي الفعلي (Cash Flow)")}</span>
          </button>
        </div>

        {/* Date Inputs */}
        <div data-tour="report-dates" className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">{tx("من:")}</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-amber-500"
          />
          <span className="text-slate-400">{tx("إلى:")}</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Accounting Explanation Callout */}
      <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs space-y-1">
        <div className="flex items-center gap-2 font-bold text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>{tx("المعادلة المحاسبية المعتمدة لصاحب الحانوت:")}</span>
        </div>
        <p className="text-slate-400">
          <span className="text-emerald-400 font-semibold">{tx("إجمالي الإيرادات")}</span> -{' '}
          <span className="text-blue-400 font-semibold">{tx("عمولات الحلاقين")}</span> ={' '}
          <span className="text-purple-400 font-semibold">{tx("نصيب الحانوت الصافي")}</span> -{' '}
          <span className="text-red-400 font-semibold">{tx("المصاريف التشغيلية")}</span> ={' '}
          <span className="text-amber-400 font-bold">{tx("صافي الربح التشغيلي")}</span> {tx("(دون أي خصم مكرر).")}
        </p>
      </div>

      {/* REPORT CONTENT: PROFIT & LOSS */}
      {reportType === 'pnl' && (
        <div className="space-y-5">
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <StatCard
              label={tx("إجمالي الإيرادات")}
              value={formatTND(pnlData?.total_revenue || 0)}
              icon={<TrendingUp className="w-5 h-5" />}
              color="green"
              loading={pnlLoading}
            />
            <StatCard
              label={tx("عمولات الحلاقين المستحقة")}
              value={formatTND(pnlData?.total_commission || 0)}
              icon={<Users className="w-5 h-5" />}
              color="blue"
              loading={pnlLoading}
            />
            <StatCard
              label={tx("نصيب الحانوت الصافي")}
              value={formatTND(pnlData?.shop_gross_share || 0)}
              icon={<Scissors className="w-5 h-5" />}
              color="purple"
              loading={pnlLoading}
            />
            <StatCard
              label={tx("صافي الربح التشغيلي")}
              value={formatTND(pnlData?.net_operating_profit || 0)}
              icon={<Wallet className="w-5 h-5" />}
              color="amber"
              loading={pnlLoading}
            />
          </div>

          {/* Statement Table */}
          <div className="bg-ink-800 rounded-2xl border border-ink-600 p-6 shadow-xl">
            <h3 className="text-white font-bold text-base mb-4 border-b border-ink-600 pb-3">
              {tx("جدول قائمة الدخل المفصل للفترة (")}{formatDate(fromDate)} {tx("إلى")} {formatDate(toDate)})
            </h3>

            <div className="space-y-3 text-sm">
              {/* Revenue */}
              <div className="flex justify-between items-center py-2.5 border-b border-slate-800">
                <span className="font-semibold text-white">{tx("1. إجمالي إيرادات الحلاقة (Gross Revenue)")}</span>
                <span className="font-bold text-emerald-400 text-base">{formatTND(pnlData?.total_revenue || 0)}</span>
              </div>

              {/* Commission deduction */}
              <div className="flex justify-between items-center py-2.5 border-b border-slate-800 ps-4">
                <span className="text-slate-300">{tx("(-) عمولات الحلاقين المكتسبة (Barber Commissions)")}</span>
                <span className="font-bold text-blue-400">-{formatTND(pnlData?.total_commission || 0)}</span>
              </div>

              {/* Shop Gross Share */}
              <div className="flex justify-between items-center py-3 bg-purple-500/10 px-4 rounded-xl border border-purple-500/20 font-bold">
                <span className="text-purple-300">{tx("(=) نصيب الحانوت الإجمالي قبل المصاريف (Shop Gross Share)")}</span>
                <span className="text-purple-300 text-base">{formatTND(pnlData?.shop_gross_share || 0)}</span>
              </div>

              {/* Expenses breakdown */}
              <div className="pt-2">
                <p className="font-semibold text-white mb-2">{tx("2. المصاريف التشغيلية (Operating Expenses):")}</p>
                <div className="space-y-1.5 ps-4">
                  {(pnlData?.expenses_breakdown || []).map((exp: any) => (
                    <div key={exp.category_id} className="flex justify-between text-xs text-slate-300 py-1">
                      <span>• {exp.category_name}</span>
                      <span className="font-semibold text-red-400">{formatTND(exp.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-xs font-bold text-slate-200 border-t border-slate-800 pt-2">
                    <span>{tx("مجموع المصاريف:")}</span>
                    <span className="text-red-400">-{formatTND(pnlData?.total_expenses || 0)}</span>
                  </div>
                </div>
              </div>

              {/* Net Profit Final */}
              <div className="flex justify-between items-center py-4 bg-amber-500/20 px-4 rounded-xl border border-amber-500/40 font-black text-base mt-4">
                <span className="text-amber-300">{tx("(=) صافي الربح التشغيلي الحقيقي (Net Operating Profit)")}</span>
                <span className="text-amber-400 text-xl">{formatTND(pnlData?.net_operating_profit || 0)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REPORT CONTENT: CASH FLOW */}
      {reportType === 'cashflow' && (
        <div className="space-y-5">
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <StatCard
              label={tx("المبالغ المقبوضة فعلياً")}
              value={formatTND(cashFlowData?.cash_in?.total_collected || 0)}
              icon={<ArrowDownLeft className="w-5 h-5" />}
              color="green"
              loading={cfLoading}
            />
            <StatCard
              label={tx("المدفوع للحلاقين")}
              value={formatTND(cashFlowData?.cash_out?.barber_payments || 0)}
              icon={<ArrowUpRight className="w-5 h-5" />}
              color="blue"
              loading={cfLoading}
            />
            <StatCard
              label={tx("المصاريف المسددة")}
              value={formatTND(cashFlowData?.cash_out?.expenses_paid || 0)}
              icon={<Wallet className="w-5 h-5" />}
              color="red"
              loading={cfLoading}
            />
            <StatCard
              label={tx("صافي الحركة النقدية")}
              value={formatTND(cashFlowData?.net_cash_flow || 0)}
              icon={<CheckCircle2 className="w-5 h-5" />}
              color="amber"
              loading={cfLoading}
            />
          </div>

          {/* Statement Table */}
          <div className="bg-ink-800 rounded-2xl border border-ink-600 p-6 shadow-xl">
            <h3 className="text-white font-bold text-base mb-4 border-b border-ink-600 pb-3">
              {tx("جدول التدفقات النقدية الفعلية (حركة الصندوق والحساب البنكي)")}
            </h3>

            <div className="space-y-4 text-sm">
              {/* Cash In */}
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                <div className="flex justify-between font-bold text-emerald-300">
                  <span>{tx("(+) التدفقات النقدية الداخلة (Cash In)")}</span>
                  <span>{formatTND(cashFlowData?.cash_in?.total_collected || 0)}</span>
                </div>
                <div className="text-xs text-slate-300 ps-3 space-y-1">
                  <div className="flex justify-between">
                    <span>{tx("• مقبوضات نقدية بالصندوق (Cash):")}</span>
                    <span>{formatTND(cashFlowData?.cash_in?.cash_collected || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{tx("• مقبوضات عبر تحويلات بنكية:")}</span>
                    <span>{formatTND(cashFlowData?.cash_in?.non_cash_collected || 0)}</span>
                  </div>
                </div>
              </div>

              {/* Cash Out */}
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 space-y-2">
                <div className="flex justify-between font-bold text-red-300">
                  <span>{tx("(-) التدفقات النقدية الخارجة (Cash Out)")}</span>
                  <span>-{formatTND((cashFlowData?.cash_out?.barber_payments || 0) + (cashFlowData?.cash_out?.expenses_paid || 0))}</span>
                </div>
                <div className="text-xs text-slate-300 ps-3 space-y-1">
                  <div className="flex justify-between">
                    <span>{tx("• مبالغ مدفوعة للحلاقين تسويات عمولات:")}</span>
                    <span className="text-blue-300">-{formatTND(cashFlowData?.cash_out?.barber_payments || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{tx("• مصاريف مسددة فعلياً (كراء، ضو، سلع...):")}</span>
                    <span className="text-red-300">-{formatTND(cashFlowData?.cash_out?.expenses_paid || 0)}</span>
                  </div>
                </div>
              </div>

              {/* Net Cash Flow */}
              <div className="flex justify-between items-center py-4 bg-emerald-500/20 px-4 rounded-xl border border-emerald-500/40 font-black text-base">
                <span className="text-emerald-300">{tx("(=) صافي الرصيد النقدي المتاح بنهاية الفترة")}</span>
                <span className="text-emerald-400 text-xl">{formatTND(cashFlowData?.net_cash_flow || 0)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
