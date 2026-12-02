import React, { useState } from 'react'
import {
  DollarSign, AlertCircle, Printer
} from 'lucide-react'
import { useSettlements, useRecordPayment } from '../hooks/useSettlements'
import { Modal } from '../components/ui/Modal'
import { Badge } from '../components/ui/Badge'
import { formatTND, formatDateTime, cn, getLocalizedName } from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import type { Barber } from '../types'

import { tx } from '../i18n'
export const Settlements: React.FC = () => {
  const { user, isOwner } = useAuth()
  const { data: settlements, isLoading } = useSettlements()
  const recordPaymentMutation = useRecordPayment()

  // Selected barber for payment
  const [payBarber, setPayBarber] = useState<Pick<Barber, 'id' | 'name' | 'name_ar' | 'commission_rate'> | null>(null)
  const [payAmount, setPayAmount] = useState<number>(0)
  const [payMethod, setPayMethod] = useState<string>('cash')
  const [payNotes, setPayNotes] = useState<string>('')

  // Printable receipt state
  const [printSettlement, setPrintSettlement] = useState<any | null>(null)

  // Find settlement data for selected barber in modal
  const activeSettlement = (settlements || []).find((s) => s.barber?.id === payBarber?.id)
  const outstanding = activeSettlement?.outstanding || 0
  const remainingAfterPayment = Math.max(0, outstanding - payAmount)

  const openPaymentModal = (barber: Pick<Barber, 'id' | 'name' | 'name_ar' | 'commission_rate'>, defaultAmt: number) => {
    setPayBarber(barber)
    setPayAmount(defaultAmt > 0 ? defaultAmt : 0)
    setPayMethod('cash')
    setPayNotes('')
  }

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payBarber || payAmount <= 0) return

    await recordPaymentMutation.mutateAsync({
      barber_id: payBarber.id,
      amount: payAmount,
      payment_method: payMethod,
      payment_date: new Date().toISOString().slice(0, 10),
      notes: payNotes,
    })
    setPayBarber(null)
  }

  const handlePrint = (item: any) => {
    setPrintSettlement(item)
    setTimeout(() => {
      window.print()
    }, 200)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div data-tour="page-header" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white">
              {user?.role === 'barber' ? tx("مستحقاتي وعمولاتي") : tx("تسوية مستحقات الحلاقين")}
            </h1>
            <Badge variant={user?.role === 'barber' ? 'amber' : 'blue'}>
              {user?.role === 'barber' ? tx("حسابي الخاص") : tx("محاسبة العمولات الفردية")}
            </Badge>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            {user?.role === 'barber'
              ? tx("كشف تفصيلي بعمولاتك المكتسبة والمدفوعات المسجلة لك مع رصيدك المتبقي")
              : tx("صرف مستحقات كل حلاق كلياً أو جزئياً مع منع تكرار الدفعات وتوليد وصولات تسوية رسمية")}
          </p>
        </div>
      </div>

      {/* Settlement Cards Grid */}
      <div data-tour="settle-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-72 bg-ink-800 rounded-2xl border border-ink-600 animate-pulse" />
          ))
        ) : (settlements || []).map((s) => {
          const barber = s.barber || { id: (s as any).barber_id, name: (s as any).name, name_ar: (s as any).name_ar || (s as any).name, commission_rate: (s as any).commission_rate }
          const earned = s.total_earned || (s as any).total_commission || 0
          const paid = s.total_paid || 0
          const balance = s.outstanding || (s as any).outstanding_commission || 0
          const percentPaid = earned > 0 ? Math.min(100, Math.round((paid / earned) * 100)) : 100

          return (
            <div
              key={barber.id}
              className="bg-ink-800 rounded-2xl border border-ink-600 p-5 flex flex-col justify-between shadow-xl relative overflow-hidden"
            >
              {/* Top Accent Gradient */}
              <div className="absolute top-0 end-0 start-0 h-1.5 bg-blue-500" />

              <div>
                {/* Header */}
                <div className="flex items-center justify-between mt-1">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 font-bold text-base">
                      {(getLocalizedName(barber) || tx("ح")).charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-base">{getLocalizedName(barber)}</h3>
                      <span className="text-xs text-amber-400 font-semibold">
                        {tx("نسبة العمولة:")} {barber.commission_rate}%
                      </span>
                    </div>
                  </div>

                  {balance > 0 ? (
                    <Badge variant="danger">{tx("مستحق للصرف")}</Badge>
                  ) : (
                    <Badge variant="success">{tx("مسوّى بالكامل")}</Badge>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="mt-5 space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">{tx("نسبة السداد:")}</span>
                    <span className="font-bold text-slate-300">{percentPaid}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        balance > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                      )}
                      style={{ width: `${percentPaid}%` }}
                    />
                  </div>
                </div>

                {/* Numbers Grid */}
                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-ink-900 border border-slate-800">
                    <span className="text-slate-400 block mb-0.5">{tx("إجمالي المكتسب")}</span>
                    <span className="text-blue-400 font-bold text-base">{formatTND(earned)}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-ink-900 border border-slate-800">
                    <span className="text-slate-400 block mb-0.5">{tx("تم صرفه فعلياً")}</span>
                    <span className="text-emerald-400 font-bold text-base">{formatTND(paid)}</span>
                  </div>
                </div>

                {/* Outstanding Balance Banner */}
                <div className={cn(
                  'mt-3 p-3 rounded-xl border flex items-center justify-between',
                  balance > 0
                    ? 'bg-red-500/10 border-red-500/30 text-red-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                )}>
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span className="text-xs font-semibold">{tx("المتبقي بذمة الحانوت:")}</span>
                  </div>
                  <span className="text-base font-black">
                    {formatTND(balance)}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-2">
                {isOwner && (
                  <button data-tour="settle-pay"
                    onClick={() => openPaymentModal(barber, balance)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-500 hover:brightness-110 text-gray-950 font-bold text-xs shadow-lg transition"
                  >
                    <DollarSign className="w-4 h-4" />
                    <span>{tx("تسجيل دفعة للحلاق")}</span>
                  </button>
                )}

                <button data-tour="settle-print"
                  onClick={() => handlePrint(s)}
                  title={tx("طباعة وصل تسوية")}
                  className={cn(
                    "p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition",
                    !isOwner && "flex-1 flex items-center justify-center gap-2 py-2.5"
                  )}
                >
                  <Printer className="w-4 h-4" />
                  {!isOwner && <span className="text-xs font-bold">{tx("طباعة كشف الحساب / الوصل")}</span>}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Record Payment Modal */}
      <Modal
        isOpen={!!payBarber}
        onClose={() => setPayBarber(null)}
        title={tx("تسجيل دفعة للحلاق: {0}", getLocalizedName(payBarber))}
        description={tx("تسجيل صرف عمولة مع إمكانية الدفع الجزئي ومنع التكرار")}
      >
        <form onSubmit={handlePaymentSubmit} className="space-y-4">
          <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">{tx("إجمالي مستحقات الحلاق المعلقة:")}</span>
            <span className="text-base font-bold text-red-400">{formatTND(outstanding)}</span>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-300">
                {tx("المبلغ المراد صرفه الآن (د.ت) *")}
              </label>
              {outstanding > 0 && (
                <button
                  type="button"
                  onClick={() => setPayAmount(outstanding)}
                  className="text-amber-400 hover:underline text-[11px] font-semibold"
                >
                  {tx("صرف كامل المبلغ المتبقي")}
                </button>
              )}
            </div>
            <input
              type="number"
              step="0.500"
              min="0.500"
              required
              value={payAmount || ''}
              onChange={(e) => setPayAmount(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-emerald-400 font-bold text-lg focus:border-emerald-500 outline-none"
              dir="ltr"
            />
          </div>

          {/* Remaining Balance Preview */}
          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">{tx("الرصيد المتبقي بعد هذه الدفعة:")}</span>
            <span className={cn('font-bold text-sm', remainingAfterPayment > 0 ? 'text-amber-400' : 'text-emerald-400')}>
              {formatTND(remainingAfterPayment)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("طريقة الدفع")}</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-emerald-500 outline-none"
              >
                <option value="cash">{tx("نقداً من الصندوق (Cash)")}</option>
                <option value="bank_transfer">{tx("تحويل بنكي (Virement)")}</option>
                <option value="other">{tx("أخرى")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("رقم المرجع (تلقائي)")}</label>
              <input
                type="text"
                disabled
                value={`PAY-${Date.now().toString().slice(-6)}`}
                className="w-full px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-500 text-xs"
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("ملاحظات الصرف")}</label>
            <input
              type="text"
              placeholder={tx("مثال: تسوية أسبوعية، دفعة على الحساب...")}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-emerald-500 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setPayBarber(null)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={recordPaymentMutation.isPending || payAmount <= 0}
              className="px-6 py-2 rounded-xl bg-emerald-500 text-gray-950 text-sm font-bold hover:brightness-110 shadow-lg transition disabled:opacity-50"
            >
              {recordPaymentMutation.isPending ? tx("جاري التسجيل...") : tx("تأكيد وصرف الدفعة")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Receipt Hidden Container */}
      {printSettlement && (
        <div id="print-section" className="hidden print:block p-8 text-black bg-[#ffffff]">
          <div className="text-center border-b pb-4 mb-4">
            <h1 className="text-2xl font-bold">{tx("صالون Barber Craft للحلاقة")}</h1>
            <p className="text-sm text-gray-600">{tx("وصل تسوية عمولة حلاق")}</p>
            <p className="text-xs text-gray-400 mt-1">{formatDateTime(new Date().toISOString())}</p>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b pb-2">
              <span className="font-semibold">{tx("اسم الحلاق:")}</span>
              <span>{getLocalizedName(printSettlement.barber)}</span>
            </div>
            <div className="flex justify-between border-b pb-2">
              <span className="font-semibold">{tx("نسبة العمولة:")}</span>
              <span>{printSettlement.barber?.commission_rate}%</span>
            </div>
            <div className="flex justify-between border-b pb-2">
              <span className="font-semibold">{tx("إجمالي العمولات المكتسبة:")}</span>
              <span>{formatTND(printSettlement.total_earned || 0)}</span>
            </div>
            <div className="flex justify-between border-b pb-2">
              <span className="font-semibold">{tx("المبالغ المدفوعة سابقاً:")}</span>
              <span>{formatTND(printSettlement.total_paid || 0)}</span>
            </div>
            <div className="flex justify-between border-b pb-2 text-base font-bold">
              <span>{tx("المبلغ المتبقي:")}</span>
              <span>{formatTND(printSettlement.outstanding || 0)}</span>
            </div>
          </div>

          <div className="mt-12 flex justify-between text-xs text-gray-600 pt-8 border-t">
            <div>
              <p>{tx("توقيع صاحب الصالون")}</p>
              <p className="mt-8">........................</p>
            </div>
            <div>
              <p>{tx("توقيع الحلاق المستلم")}</p>
              <p className="mt-8">........................</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
