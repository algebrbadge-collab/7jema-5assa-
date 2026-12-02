import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Zap, Scissors, Check, Clock
} from 'lucide-react'
import { useBarbers } from '../hooks/useBarbers'
import { useServices } from '../hooks/useServices'
import { useTransactions, useCreateTransaction } from '../hooks/useTransactions'
import { Badge } from '../components/ui/Badge'
import { formatTND, formatDateTime, cn, getLocalizedName } from '../lib/utils'

import { tx, getI18nLocale } from '../i18n'
type QuickEntryService = {
  id: string
  service_id?: string
  name: string
  name_ar: string
  price: number
  icon: string
}

const defaultQuickServices: QuickEntryService[] = [
  { id: 'quick-haircut', name_ar: "قصة شعر", name: 'Haircut', price: 8.000, icon: '' },
  { id: 'quick-haircut-beard', name_ar: "قصة شعر + لحية", name: 'Haircut + beard', price: 12.000, icon: '' },
  { id: 'quick-beard', name_ar: "تشكيل اللحية", name: 'Beard trim', price: 5.000, icon: '' },
  { id: 'quick-kids', name_ar: "قصة أطفال", name: 'Kids haircut', price: 6.000, icon: '' },
  { id: 'quick-grooming', name_ar: "باقة العناية الكاملة", name: 'Full grooming', price: 18.000, icon: '' },
]

// Built-in templates store their Arabic name as data; in Tunisian mode show the
// Tunisian wording on screen without changing what gets saved.
const displayServiceName = (svc: { id?: string; name?: string; name_ar?: string } | null | undefined) =>
  svc?.id?.startsWith('quick-') && svc.name_ar && getI18nLocale() === 'ar-TN' ? tx(svc.name_ar) : getLocalizedName(svc)

export const QuickEntry: React.FC = () => {
  const { data: barbers, isLoading: barbersLoading } = useBarbers(true)
  const { data: dbServices } = useServices()

  const quickServices: QuickEntryService[] = (dbServices && dbServices.length > 0)
    ? dbServices.map((s) => ({
        ...s,
        service_id: s.id,
        icon: '',
      }))
    : defaultQuickServices

  const [selectedBarberId, setSelectedBarberId] = useState<string>('')
  const [selectedService, setSelectedService] = useState<QuickEntryService | null>(null)
  const [customPrice, setCustomPrice] = useState<number | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer'>('cash')

  const createMutation = useCreateTransaction()
  const { data: txResponse } = useTransactions({ limit: 5 })

  // Active barber
  const activeBarber = (barbers || []).find(b => b.id === selectedBarberId) || (barbers || [])[0]
  const rate = activeBarber?.commission_rate || 50

  // Active service initialization
  const activeService = selectedService || quickServices[0]
  const currentPrice = customPrice ?? activeService?.price ?? 8.000

  // Live Calculations
  const barberCut = Number(((currentPrice * rate) / 100).toFixed(3))
  const shopCut = Number((currentPrice - barberCut).toFixed(3))

  const handleServiceClick = (svc: QuickEntryService) => {
    setSelectedService(svc)
    setCustomPrice(svc.price)
  }

  const handleQuickSubmit = () => {
    if (!activeBarber || currentPrice <= 0) return

    createMutation.mutate({
      barber_id: activeBarber.id,
      service_id: activeService?.service_id,
      service_name: getLocalizedName(activeService) || tx("خدمة سريعة"),
      service_price: currentPrice,
      payment_method: paymentMethod,
      payment_status: 'paid',
      amount_collected: currentPrice,
      transaction_date: new Date().toISOString(),
    })
  }

  const recentTxs: any[] = Array.isArray(txResponse) ? txResponse : (txResponse as any)?.data || []

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      {/* Header */}
      <div data-tour="page-header" className="text-center md:text-start">
        <div className="flex items-center gap-2 justify-center md:justify-start">
          <Zap className="w-6 h-6 text-amber-400 fill-amber-400" />
          <h1 className="text-2xl font-black text-white">{tx("شاشة الإدخال السريع (POS)")}</h1>
          <Badge variant="amber">{tx("تسجيل بنقرة واحدة")}</Badge>
        </div>
        <p className="text-slate-400 text-xs mt-1">
          {tx("مصممة خصيصاً لساعات العمل والذروة لتسجيل الخدمات وقبض الدينار دون تأخير")}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 1 & 2: Main Entry Area */}
        <div className="md:col-span-2 space-y-4">
          {/* 1. Pick Barber */}
          <div data-tour="qe-barber" className="bg-ink-800 rounded-2xl border border-ink-600 p-4">
            <label className="block text-xs font-bold text-slate-300 mb-2.5">
              {tx("1. اختر الحلاق المنفذ للخدمة:")}
            </label>
            {!barbersLoading && (!barbers || barbers.length === 0) ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-center">
                <p className="text-sm text-slate-300">{tx("أضف حلاقاً نشطاً قبل تسجيل أول معاملة.")}</p>
                <Link to="/barbers" className="inline-block mt-2 text-xs font-bold text-amber-400 hover:text-amber-300">
                  {tx("إدارة الحلاقين")}
                </Link>
              </div>
            ) : (
            <div className="grid grid-cols-3 gap-2">
              {(barbers || []).map((b) => {
                const isSelected = activeBarber?.id === b.id
                return (
                  <button
                    type="button"
                    key={b.id}
                    onClick={() => setSelectedBarberId(b.id)}
                    className={cn(
                      'p-3 rounded-xl border text-center transition-all',
                      isSelected
                        ? 'bg-amber-500/20 border-amber-500 text-white shadow-lg'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    )}
                  >
                    <div className="w-8 h-8 rounded-full bg-slate-800 mx-auto flex items-center justify-center font-bold text-amber-400 text-xs mb-1.5">
                      {(getLocalizedName(b)).charAt(0)}
                    </div>
                    <p className="font-bold text-xs truncate">{getLocalizedName(b)}</p>
                    <p className="text-[11px] text-amber-400 font-semibold">{b.commission_rate}{tx("% عمولة")}</p>
                  </button>
                )
              })}
            </div>
            )}
          </div>

          {/* 2. Pick Service */}
          <div data-tour="qe-service" className="bg-ink-800 rounded-2xl border border-ink-600 p-4">
            <label className="block text-xs font-bold text-slate-300 mb-2.5">
              {tx("2. اختر نوع الخدمة:")}
            </label>
            {(!dbServices || dbServices.length === 0) && (
              <p className="text-[11px] text-slate-500 mb-3">
                {tx("قوالب بيع سريعة؛ تُسجّل كخدمة مخصصة دون ربطها بخدمة من الدليل.")}
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {quickServices.map((svc, idx) => {
                const isSelected = (selectedService?.id || quickServices[0]?.id) === svc.id
                return (
                  <button
                    type="button"
                    key={svc.id}
                    onClick={() => handleServiceClick(svc)}
                    className={cn(
                      'p-3 rounded-xl border text-center transition-all flex flex-col justify-between h-24',
                      isSelected
                        ? 'bg-amber-500/20 border-amber-500 text-white shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    )}
                  >
                    <span className="num text-[11px] text-slate-500 text-start">{String(idx + 1).padStart(2, "0")}</span>
                    <span className="text-xs font-semibold leading-tight line-clamp-1">{displayServiceName(svc)}</span>
                    <span className="text-amber-400 font-bold text-xs">{formatTND(svc.price)}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Price Adjuster */}
          <div data-tour="qe-price" className="bg-ink-800 rounded-2xl border border-ink-600 p-4 flex items-center justify-between flex-wrap gap-3">
            <div>
              <span className="text-xs text-slate-400 block">{tx("السعر القابل للتعديل:")}</span>
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="number"
                  step="0.500"
                  min="1"
                  value={customPrice ?? activeService?.price ?? 8}
                  onChange={(e) => setCustomPrice(parseFloat(e.target.value) || 0)}
                  className="w-32 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-amber-400 font-bold text-xl outline-none"
                  dir="ltr"
                />
                <span className="text-sm font-bold text-slate-400">{tx("د.ت")}</span>
              </div>
            </div>

            {/* Quick adjust chips */}
            <div className="flex gap-1.5">
              {[+5, +10, -5].map((delta) => (
                <button
                  type="button"
                  key={delta}
                  onClick={() => setCustomPrice(Math.max(1, currentPrice + delta))}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-slate-300 hover:text-white transition"
                  dir="ltr"
                >
                  {delta > 0 ? `+${delta}` : delta} {tx("د.ت")}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Step 3: Big Save Card */}
        <div className="space-y-4">
          <div data-tour="qe-summary" className="bg-ink-800 rounded-2xl border border-amber-500/30 p-5 shadow-2xl flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center gap-2 mb-4 border-b border-slate-800 pb-3">
                <Scissors className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-white text-base">{tx("ملخص الحساب اللحظي")}</h3>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center text-slate-400">
                  <span>{tx("الحلاق المنفذ:")}</span>
                  <span className="font-bold text-white text-sm">{activeBarber?.name_ar || tx("اختر حلاقاً")}</span>
                </div>

                <div className="flex justify-between items-center text-slate-400">
                  <span>{tx("الخدمة:")}</span>
                  <span className="font-bold text-white text-sm">{displayServiceName(activeService) || tx("خدمة سريعة")}</span>
                </div>

                <div className="flex justify-between items-center text-slate-400">
                  <span>{tx("المبلغ المقبوض:")}</span>
                  <span className="font-bold text-emerald-400 text-lg">{formatTND(currentPrice)}</span>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2 mt-2">
                  <div className="flex justify-between">
                    <span className="text-blue-300">{tx("عمولة الحلاق (")}{rate}%):</span>
                    <span className="font-bold text-blue-400 text-sm">{formatTND(barberCut)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-purple-300">{tx("نصيب الحانوت الصافي:")}</span>
                    <span className="font-bold text-purple-400 text-sm">{formatTND(shopCut)}</span>
                  </div>
                </div>

                {/* Payment method selector */}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={cn(
                      'flex-1 py-2 rounded-xl text-xs font-bold border transition',
                      paymentMethod === 'cash'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    )}
                  >
                    {tx("نقداً (Espèce)")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank_transfer')}
                    className={cn(
                      'flex-1 py-2 rounded-xl text-xs font-bold border transition',
                      paymentMethod === 'bank_transfer'
                        ? 'bg-blue-500/20 border-blue-500 text-blue-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    )}
                  >
                    {tx("تحويل")}
                  </button>
                </div>
              </div>
            </div>

            {/* Giant Submit Button */}
            <button
              onClick={handleQuickSubmit}
              disabled={createMutation.isPending || currentPrice <= 0 || !activeBarber}
              className="w-full mt-6 py-4 rounded-xl bg-amber-500 text-gray-950 font-black text-base hover:brightness-110 shadow-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Check className="w-5 h-5 stroke-[3]" />
              <span>{createMutation.isPending ? tx("جاري التسجيل...") : tx("تسجيل وقبض الآن")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Recent Entries */}
      <div data-tour="qe-recent" className="bg-ink-800 rounded-2xl border border-ink-600 p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400" />
            <h3 className="font-bold text-white text-sm">{tx("آخر المعاملات المسجلة اليوم")}</h3>
          </div>
          <span className="text-xs text-slate-500">{tx("محدثة لحظياً")}</span>
        </div>

        <div className="divide-y divide-slate-800">
          {recentTxs.slice(0, 4).map((txn: any) => (
            <div key={txn.id} className="py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center text-amber-400 font-bold">
                  {(txn.barber?.name_ar || txn.barbers?.name_ar || tx("ح")).charAt(0)}
                </span>
                <div>
                  <span className="font-semibold text-white block">
                    {txn.service_name_snapshot || tx("خدمة")}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {tx("بواسطة")} {txn.barber?.name_ar || txn.barbers?.name_ar || tx("حلاق")}
                  </span>
                </div>
              </div>

              <div className="text-end" dir="ltr">
                <span className="font-bold text-emerald-400 block">{formatTND(txn.price || 0)}</span>
                <span className="text-[10px] text-slate-500">{formatDateTime(txn.transaction_date || txn.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
