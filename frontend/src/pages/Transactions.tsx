import React, { useState } from 'react'
import {
  Plus, Search, RotateCcw, Scissors, ChevronDown
} from 'lucide-react'
import { useTransactions, useCreateTransaction, useVoidTransaction } from '../hooks/useTransactions'
import { useBarbers } from '../hooks/useBarbers'
import { useServices } from '../hooks/useServices'
import { Modal } from '../components/ui/Modal'
import { Badge } from '../components/ui/Badge'
import { formatTND, formatDateTime, paymentMethodLabel, cn, getLocalizedName } from '../lib/utils'
import { useAuth } from '../contexts/AuthContext'
import type { Transaction } from '../types'

import { tx } from '../i18n'
type SuggestedService = {
  id: string
  catalog_id?: string
  name_ar: string
  name: string
  price: number
}

const fallbackServices: SuggestedService[] = [
  { id: 'template-haircut', name_ar: tx("قصة شعر"), name: 'Haircut', price: 8.000 },
  { id: 'template-haircut-beard', name_ar: tx("قصة شعر + لحية"), name: 'Haircut + beard', price: 12.000 },
  { id: 'template-beard', name_ar: tx("تشكيل اللحية"), name: 'Beard trim', price: 5.000 },
  { id: 'template-kids', name_ar: tx("قصة أطفال"), name: 'Kids haircut', price: 6.000 },
  { id: 'template-grooming', name_ar: tx("باقة العناية الكاملة"), name: 'Full grooming', price: 18.000 },
]

export const Transactions: React.FC = () => {
  const { user } = useAuth()
  const { data: barbers } = useBarbers(true)
  const { data: dbServices } = useServices()
  const availableServices: SuggestedService[] = dbServices && dbServices.length > 0
    ? dbServices.map((service) => ({ ...service, catalog_id: service.id }))
    : fallbackServices

  const [selectedBarberId, setSelectedBarberId] = useState<string>(() => user?.barber_id || '')
  const [searchQuery, setSearchQuery] = useState('')

  const effectiveBarberId = user?.role === 'barber' ? user.barber_id : selectedBarberId

  const { data: txResponse, isLoading } = useTransactions({
    barber_id: effectiveBarberId || undefined,
  })

  const createMutation = useCreateTransaction()
  const voidMutation = useVoidTransaction()

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [voidingTx, setVoidingTx] = useState<Transaction | null>(null)
  const [voidReason, setVoidReason] = useState('')

  // Form states
  const [formData, setFormData] = useState<{
    barber_id: string
    service_id: string
    service_name: string
    custom_price: number
    payment_method: 'cash' | 'bank_transfer' | 'other'
    payment_status: 'paid' | 'unpaid'
    notes: string
  }>({
    barber_id: '',
    service_id: '',
    service_name: tx("قصة شعر"),
    custom_price: 8.000,
    payment_method: 'cash',
    payment_status: 'paid',
    notes: '',
  })

  // Selected barber in form
  const activeFormBarber = (barbers || []).find((b) => b.id === formData.barber_id) || (barbers || [])[0]
  const commissionRate = activeFormBarber ? activeFormBarber.commission_rate : 50

  // Real-time calculations with exact millimes
  const price = Number(formData.custom_price) || 0
  const calcCommission = Number(((price * commissionRate) / 100).toFixed(3))
  const calcShopShare = Number((price - calcCommission).toFixed(3))

  const handleOpenAdd = () => {
    const firstBarber = (barbers || [])[0]
    const firstSvc = availableServices[0]
    setFormData({
      barber_id: firstBarber ? firstBarber.id : '',
      service_id: firstSvc?.catalog_id || '',
      service_name: firstSvc ? (getLocalizedName(firstSvc)) : tx("قصة شعر"),
      custom_price: firstSvc ? firstSvc.price : 8.000,
      payment_method: 'cash',
      payment_status: 'paid',
      notes: '',
    })
    setIsAddOpen(true)
  }

  const handleServiceSelect = (svcId: string) => {
    const svc = availableServices.find((s) => s.id === svcId)
    if (svc) {
      setFormData((prev) => ({
        ...prev,
        service_id: svc.catalog_id || '',
        service_name: getLocalizedName(svc),
        custom_price: svc.price,
      }))
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const barberId = formData.barber_id || activeFormBarber?.id
    const serviceName = formData.service_name.trim()
    if (!barberId || !serviceName || price <= 0) return

    createMutation.mutate({
      barber_id: barberId,
      service_id: formData.service_id || undefined,
      service_name: serviceName,
      service_price: price,
      payment_method: formData.payment_method,
      payment_status: formData.payment_status,
      amount_collected: formData.payment_status === 'paid' ? price : 0,
      notes: formData.notes,
      transaction_date: new Date().toISOString(),
    }, {
      onSuccess: () => setIsAddOpen(false),
    })
  }

  const handleVoidConfirm = () => {
    if (!voidingTx || !voidReason.trim()) return
    voidMutation.mutate({
      id: voidingTx.id,
      reason: voidReason.trim(),
    }, {
      onSuccess: () => {
        setVoidingTx(null)
        setVoidReason('')
      },
    })
  }

  // Handle data format from backend
  const rawList = Array.isArray(txResponse) ? txResponse : (txResponse as any)?.data || []
  const filteredTxs = rawList.filter((txn: Transaction) => {
    if (selectedBarberId && txn.barber_id !== selectedBarberId) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      const bName = (getLocalizedName(txn.barber) || '').toLowerCase()
      const sName = (txn.service_name_snapshot || '').toLowerCase()
      return bName.includes(q) || sName.includes(q)
    }
    return true
  })

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div data-tour="page-header" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white">
              {user?.role === 'barber' ? tx("خدماتي المنجزة") : tx("سجل المعاملات والخدمات")}
            </h1>
            <Badge variant={user?.role === 'barber' ? 'amber' : 'success'}>
              {user?.role === 'barber' ? tx("حسابي الخاص") : tx("لحظي مع التجميد المالي")}
            </Badge>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            {user?.role === 'barber'
              ? tx("سجل العمليات والخدمات التي قمت بها مع توثيق أسعارها والعمولات المحتسبة لك")
              : tx("تسجيل كل خدمة مع حفظ لقطة تاريخية غير قابلة للتغيير لسعر الخدمة ونسبة عمولة الحلاق")}
          </p>
        </div>

        <button data-tour="tx-add"
          onClick={handleOpenAdd}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-gray-950 font-bold hover:brightness-110 shadow-lg transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>{tx("تسجيل خدمة جديدة")}</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div data-tour="tx-filters" className="p-4 rounded-xl bg-ink-800 border border-ink-600 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Barber filter (Only shown to owner) */}
          {user?.role !== 'barber' && (
            <div className="relative">
              <select
                value={selectedBarberId}
                onChange={(e) => setSelectedBarberId(e.target.value)}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-semibold focus:border-amber-500 outline-none appearance-none ps-8 cursor-pointer"
              >
                <option value="">{tx("جميع الحلاقين")}</option>
                {(barbers || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {getLocalizedName(b)} ({b.commission_rate}%)
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute end-2.5 top-3 pointer-events-none" />
            </div>
          )}

          {/* Search box */}
          <div className="relative">
            <input
              type="text"
              placeholder={tx("بحث بالحلاق أو الخدمة...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="px-8 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs placeholder-slate-500 focus:border-amber-500 outline-none w-56"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-3" />
          </div>
        </div>

        <div className="text-xs text-slate-400">
          {tx("إجمالي المعاملات:")} <span className="font-bold text-white">{filteredTxs.length}</span>
        </div>
      </div>

      {/* Transactions Table */}
      <div data-tour="tx-table" className="bg-ink-800 rounded-2xl border border-ink-600 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="bg-slate-900/60 border-b border-ink-600 text-slate-400 font-semibold uppercase">
                <th className="py-3 px-4">{tx("التاريخ والوقت")}</th>
                <th className="py-3 px-4">{tx("الحلاق")}</th>
                <th className="py-3 px-4">{tx("الخدمة")}</th>
                <th className="py-3 px-4">{tx("السعر الإجمالي")}</th>
                <th className="py-3 px-4">{tx("نسبة الحلاق")}</th>
                <th className="py-3 px-4">{tx("عمولة الحلاق")}</th>
                <th className="py-3 px-4">{tx("نصيب الحانوت")}</th>
                <th className="py-3 px-4">{tx("طريقة الدفع")}</th>
                <th className="py-3 px-4">{tx("الحالة")}</th>
                <th className="py-3 px-4 text-center">{tx("إجراءات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-600/60">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={10} className="py-4 px-4">
                      <div className="h-6 bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : filteredTxs.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    <Scissors className="w-8 h-8 mx-auto text-slate-600 mb-2" />
                    <p className="text-sm">{tx("لا توجد معاملات مسجلة")}</p>
                  </td>
                </tr>
              ) : (
                filteredTxs.map((txn: any) => {
                  const isVoid = txn.status === 'void' || txn.is_void

                  return (
                    <tr
                      key={txn.id}
                      className={cn(
                        'hover:bg-white/[0.02] transition',
                        isVoid && 'opacity-50 bg-red-500/[0.02]'
                      )}
                    >
                      <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                        {formatDateTime(txn.transaction_date || txn.created_at)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-white">
                        {txn.barber?.name_ar || getLocalizedName(txn.barbers) || txn.barber?.name || tx("حلاق")}
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        {txn.service_name_snapshot || txn.services?.name || tx("خدمة")}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-emerald-400 whitespace-nowrap">
                        {formatTND(txn.price || txn.service_price_snapshot || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-amber-400 font-bold">
                          {txn.commission_rate_snapshot || 0}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-blue-400 whitespace-nowrap">
                        {formatTND(txn.commission_amount || 0)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-purple-400 whitespace-nowrap">
                        {formatTND(txn.shop_share || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {paymentMethodLabel(txn.payment_method)}
                      </td>
                      <td className="py-3.5 px-4">
                        {isVoid ? (
                          <Badge variant="danger">{tx("ملغاة")}</Badge>
                        ) : txn.payment_status === 'paid' ? (
                          <Badge variant="success">{tx("مدفوعة")}</Badge>
                        ) : (
                          <Badge variant="warning">{tx("معلقة")}</Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {!isVoid && (
                          <button
                            onClick={() => setVoidingTx(txn)}
                            title={tx("إلغاء المعاملة وتوثيق السبب")}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Transaction Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title={tx("تسجيل خدمة جديدة")}
        description={tx("تسجيل الخدمة واحتساب العمولة ونصف الحانوت بالمليم التونسي")}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Barber Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("اختر الحلاق *")}
            </label>
            <select
              required
              value={formData.barber_id}
              onChange={(e) => setFormData({ ...formData, barber_id: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm focus:border-amber-500 outline-none"
            >
              {(barbers || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {getLocalizedName(b)} {tx("(عمولته الحالية:")} {b.commission_rate}%)
                </option>
              ))}
            </select>
          </div>

          {/* Quick Service Selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {tx("نوع الخدمة المقترحة")}
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
              {availableServices.map((svc) => (
                <button
                  type="button"
                  key={svc.id}
                  onClick={() => handleServiceSelect(svc.id)}
                  className={cn(
                    'p-2.5 rounded-xl border text-start text-xs transition-all',
                    formData.service_id === svc.id
                      ? 'bg-amber-500/15 border-amber-500 text-white font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  )}
                >
                  <p className="truncate">{getLocalizedName(svc)}</p>
                  <p className="text-amber-400 font-bold mt-0.5">{formatTND(svc.price)}</p>
                </button>
              ))}
            </div>
            {(!dbServices || dbServices.length === 0) && (
              <p className="text-[11px] text-slate-500 mt-2">
                {tx("قوالب أسعار فقط؛ سيتم حفظ المعاملة كخدمة مخصصة دون معرّف من دليل الخدمات.")}
              </p>
            )}
            <input
              type="text"
              required
              maxLength={120}
              value={formData.service_name}
              onChange={(e) => setFormData({ ...formData, service_name: e.target.value })}
              placeholder={tx("اسم الخدمة المسجل في المعاملة")}
              className="w-full mt-3 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
              dir="auto"
            />
          </div>

          {/* Price input (editable) */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("سعر الخدمة الفعلي (د.ت) *")}
            </label>
            <input
              type="number"
              step="0.500"
              min="1"
              required
              value={formData.custom_price}
              onChange={(e) => setFormData({ ...formData, custom_price: parseFloat(e.target.value) || 0 })}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-amber-400 font-bold text-lg focus:border-amber-500 outline-none"
              dir="ltr"
            />
          </div>

          {/* REAL-TIME CALCULATION PREVIEW */}
          <div className="p-4 rounded-xl bg-slate-900 border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
              <span>{tx("نسبة عمولة الحلاق المحفوظة:")}</span>
              <span className="font-bold text-amber-400">{commissionRate}%</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-blue-300">{tx("عمولة الحلاق (")}{price} × {commissionRate}%):</span>
              <span className="font-black text-blue-400 text-base">{formatTND(calcCommission)}</span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-purple-300">{tx("نصيب الحانوت الصافي:")}</span>
              <span className="font-black text-purple-400 text-base">{formatTND(calcShopShare)}</span>
            </div>
          </div>

          {/* Payment Method & Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("طريقة الدفع")}</label>
              <select
                value={formData.payment_method}
                onChange={(e) => setFormData({ ...formData, payment_method: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
              >
                <option value="cash">{tx("نقداً (Espèce)")}</option>
                <option value="bank_transfer">{tx("تحويل بنكي (Virement)")}</option>
                <option value="other">{tx("أخرى")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("حالة الدفع")}</label>
              <select
                value={formData.payment_status}
                onChange={(e) => setFormData({ ...formData, payment_status: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
              >
                <option value="paid">{tx("تم القبض فوراً")}</option>
                <option value="unpaid">{tx("آجل / غير مقبوض")}</option>
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("ملاحظات (اختياري)")}</label>
            <input
              type="text"
              placeholder={tx("اسم الزبون أو تفاصيل إضافية...")}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || price <= 0}
              className="px-6 py-2 rounded-xl bg-amber-500 text-gray-950 text-sm font-bold hover:brightness-110 shadow-lg transition disabled:opacity-50"
            >
              {createMutation.isPending ? tx("جاري الحفظ...") : tx("تأكيد وحفظ المعاملة")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Void Modal */}
      <Modal
        isOpen={!!voidingTx}
        onClose={() => setVoidingTx(null)}
        title={tx("إلغاء المعاملة (Reversal)")}
        description={tx("المعاملات المالية لا تُحذف صامتاً - يجب توثيق سبب الإلغاء بدقة للتدقيق المالي")}
      >
        <div className="space-y-4">
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-300">
            <p className="font-bold mb-1">{tx("تفاصيل المعاملة المراد إلغاؤها:")}</p>
            <p>{tx("الخدمة:")} {voidingTx?.service_name_snapshot}</p>
            <p>{tx("المبلغ:")} {formatTND(voidingTx?.amount_collected ?? voidingTx?.service_price_snapshot ?? 0)}</p>
            <p>{tx("الحلاق:")} {getLocalizedName(voidingTx?.barber) || tx("حلاق")}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("سبب الإلغاء (إلزامي للرقابة المحاسبية) *")}
            </label>
            <textarea
              required
              rows={3}
              placeholder={tx("مثال: خطأ في إدخال السعر، الزبون لم يكمل الخدمة...")}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-red-500 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVoidingTx(null)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("تراجع")}
            </button>
            <button
              type="button"
              onClick={handleVoidConfirm}
              disabled={voidMutation.isPending || !voidReason.trim()}
              className="px-5 py-2 rounded-xl bg-red-400 text-[#ffffff] text-sm font-bold hover:bg-red-500 transition disabled:opacity-50"
            >
              {voidMutation.isPending ? tx("جاري الإلغاء...") : tx("تأكيد الإلغاء وتعديل الأرصدة")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
