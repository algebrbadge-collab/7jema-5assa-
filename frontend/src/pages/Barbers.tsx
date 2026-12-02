import React, { useState } from 'react'
import {
  UserPlus, Edit3, ShieldAlert, History, Phone, Percent,
  AlertTriangle
} from 'lucide-react'
import {
  useBarbers,
  useCreateBarber,
  useUpdateBarber,
  useBarberCommissionHistory,
} from '../hooks/useBarbers'
import { useDashboardBarberSummary } from '../hooks/useDashboard'
import { Modal } from '../components/ui/Modal'
import { Badge } from '../components/ui/Badge'
import { formatTND, formatDateArabic, cn, getLocalizedName } from '../lib/utils'
import type { Barber, BarberFormData } from '../types'

import { tx } from '../i18n'
export const Barbers: React.FC = () => {
  const { data: barbers, isLoading: barbersLoading } = useBarbers()
  const { data: summary } = useDashboardBarberSummary('month')

  const createMutation = useCreateBarber()
  const updateMutation = useUpdateBarber()

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editBarber, setEditBarber] = useState<Barber | null>(null)
  const [historyBarber, setHistoryBarber] = useState<Barber | null>(null)

  // Form states
  const [formData, setFormData] = useState<BarberFormData>({
    name_ar: '',
    name: '',
    phone: '',
    commission_rate: 50,
  })

  const { data: historyData, isLoading: historyLoading } = useBarberCommissionHistory(historyBarber?.id || '')

  const openAddModal = () => {
    setFormData({ name_ar: '', name: '', phone: '', commission_rate: 50 })
    setIsAddOpen(true)
  }

  const openEditModal = (b: Barber) => {
    setEditBarber(b)
    setFormData({
      name_ar: getLocalizedName(b),
      name: b.name,
      phone: b.phone || '',
      commission_rate: b.commission_rate,
    })
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name_ar.trim()) return
    await createMutation.mutateAsync(formData)
    setIsAddOpen(false)
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editBarber || !formData.name_ar.trim()) return
    await updateMutation.mutateAsync({
      id: editBarber.id,
      ...formData,
    })
    setEditBarber(null)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div data-tour="page-header" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white">{tx("إدارة الحلاقين والعمولات")}</h1>
            <Badge variant="info">{tx("مستقل لكل حلاق")}</Badge>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            {tx("تحكم دقيق بنسبة العمولة لكل حلاق مع تجميد النسب التاريخية للمعاملات السابقة")}
          </p>
        </div>

        <button data-tour="barber-add"
          onClick={openAddModal}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-gray-950 font-bold hover:brightness-110 shadow-lg transition-all"
        >
          <UserPlus className="w-4 h-4" />
          <span>{tx("إضافة حلاق جديد")}</span>
        </button>
      </div>

      {/* Critical Rule Callout */}
      <div data-tour="barber-rule" className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-bold text-amber-300">{tx("مبدأ النزاهة المحاسبية (Historical Snapshots):")}</p>
          <p className="text-slate-300 mt-0.5">
            {tx("تغيير نسبة عمولة أي حلاق يُطبّق فقط على المعاملات الجديدة. جميع المعاملات السابقة تظل محفوظة بالنسب والمبالغ التي أُنجزت بها دون أي تغيير.")}
          </p>
        </div>
      </div>

      {/* Barbers Grid */}
      <div data-tour="barber-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {barbersLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 bg-ink-800 rounded-2xl border border-ink-600 animate-pulse" />
          ))
        ) : (barbers || []).map((barber) => {
          const stats = summary?.find((s) => s.barber?.id === barber.id || s.barber_id === barber.id)
          const isOutstanding = (stats?.outstanding || 0) > 0

          return (
            <div
              key={barber.id}
              className="bg-ink-800 rounded-2xl border border-ink-600 hover:border-slate-500 transition-all p-5 flex flex-col justify-between shadow-lg"
            >
              <div>
                {/* Header card */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold text-lg">
                      {(getLocalizedName(barber)).charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-white font-bold text-base">{getLocalizedName(barber)}</h3>
                      <div className="flex items-center gap-2 mt-0.5">
                        {barber.phone && (
                          <span className="text-xs text-slate-400 flex items-center gap-1" dir="ltr">
                            <Phone className="w-3 h-3" />
                            {barber.phone}
                          </span>
                        )}
                        <Badge variant={barber.is_active ? 'success' : 'neutral'}>
                          {barber.is_active ? tx("نشط") : tx("متوقف")}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setHistoryBarber(barber)}
                      title={tx("سجل تغييرات النسبة")}
                      className="p-2 rounded-lg bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition"
                    >
                      <History className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEditModal(barber)}
                      title={tx("تعديل الحلاق والنسبة")}
                      className="p-2 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Commission Highlight */}
                <div className="mt-4 p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Percent className="w-4 h-4 text-amber-400" />
                    <span className="text-xs text-slate-400">{tx("نسبة العمولة الحالية:")}</span>
                  </div>
                  <span className="text-lg font-black text-amber-400">
                    {barber.commission_rate}%
                  </span>
                </div>

                {/* Financial Summary */}
                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-ink-900 border border-slate-800">
                    <span className="text-slate-400 block mb-0.5">{tx("الإيرادات المحققة")}</span>
                    <span className="text-emerald-400 font-bold text-sm">
                      {formatTND(stats?.total_revenue || 0)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-ink-900 border border-slate-800">
                    <span className="text-slate-400 block mb-0.5">{tx("العمولات المستحقة")}</span>
                    <span className="text-blue-400 font-bold text-sm">
                      {formatTND(stats?.commission_earned || 0)}
                    </span>
                  </div>
                </div>

                {/* Outstanding Indicator */}
                <div className={cn(
                  'mt-3 p-2.5 rounded-lg border flex items-center justify-between text-xs',
                  isOutstanding
                    ? 'bg-red-500/10 border-red-500/30 text-red-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                )}>
                  <span>{tx("المبلغ المتبقي بذمة الحانوت:")}</span>
                  <span className="font-bold text-sm">
                    {formatTND(stats?.outstanding || 0)}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>{tx("تاريخ التسجيل:")}</span>
                <span>{formatDateArabic(barber.created_at)}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Add Barber Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title={tx("إضافة حلاق جديد")}
        description={tx("حدد اسم الحلاق ونسبة العمولة الخاصة به")}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("اسم الحلاق (بالعربية) *")}
            </label>
            <input
              type="text"
              required
              placeholder={tx("مثال: حمادي، سامي...")}
              value={formData.name_ar}
              onChange={(e) => setFormData({ ...formData, name_ar: e.target.value, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm focus:border-amber-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("رقم الهاتف (اختياري)")}
            </label>
            <input
              type="text"
              placeholder="20 123 456"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm focus:border-amber-500 outline-none"
              dir="ltr"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-300">
                {tx("نسبة العمولة (%) *")}
              </label>
              <span className="text-amber-400 font-bold text-sm">
                {formData.commission_rate}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={formData.commission_rate}
              onChange={(e) => setFormData({ ...formData, commission_rate: Number(e.target.value) })}
              className="w-full accent-amber-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 mt-1">
              <span>{tx("0% (أجر ثابت)")}</span>
              <span>{tx("50% (نصف بنصف)")}</span>
              <span>100%</span>
            </div>
          </div>

          <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-1">
            <p className="font-semibold text-slate-300">{tx("مثال على خدمة بقيمة 20.000 د.ت:")}</p>
            <div className="flex justify-between">
              <span>{tx("عمولة الحلاق:")}</span>
              <span className="text-blue-400 font-bold">
                {((20 * formData.commission_rate) / 100).toFixed(3)} {tx("د.ت")}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{tx("نصيب الحانوت:")}</span>
              <span className="text-purple-400 font-bold">
                {(20 - (20 * formData.commission_rate) / 100).toFixed(3)} {tx("د.ت")}
              </span>
            </div>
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
              disabled={createMutation.isPending}
              className="px-5 py-2 rounded-xl bg-amber-500 text-gray-950 text-sm font-bold hover:brightness-110 shadow-lg transition disabled:opacity-50"
            >
              {createMutation.isPending ? tx("جاري الإضافة...") : tx("حفظ الحلاق")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Barber Modal */}
      <Modal
        isOpen={!!editBarber}
        onClose={() => setEditBarber(null)}
        title={tx("تعديل الحلاق: {0}", getLocalizedName(editBarber))}
        description={tx("تعديل الاسم أو النسبة")}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("الاسم *")}
            </label>
            <input
              type="text"
              required
              value={formData.name_ar}
              onChange={(e) => setFormData({ ...formData, name_ar: e.target.value, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-[#ffffff] text-sm focus:border-amber-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("رقم الهاتف")}
            </label>
            <input
              type="text"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-[#ffffff] text-sm focus:border-amber-500 outline-none"
              dir="ltr"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-300">
                {tx("نسبة العمولة الجديدة (%)")}
              </label>
              <span className="text-amber-400 font-bold text-sm">
                {formData.commission_rate}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={formData.commission_rate}
              onChange={(e) => setFormData({ ...formData, commission_rate: Number(e.target.value) })}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Prominent Safety Notice */}
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-xs text-blue-300 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-blue-200">
              <AlertTriangle className="w-4 h-4 text-blue-400" />
              <span>{tx("ملاحظة محاسبية هامة:")}</span>
            </div>
            <p>
              {tx("تغيير النسبة الآن لن يؤثر على أي معاملة سابقة مسجلة. سيتم تسجيل تاريخ تغيير النسبة في سجل المراقبة.")}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setEditBarber(null)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="px-5 py-2 rounded-xl bg-amber-500 text-gray-950 text-sm font-bold hover:brightness-110 shadow-lg transition disabled:opacity-50"
            >
              {updateMutation.isPending ? tx("جاري التحديث...") : tx("تأكيد التعديل")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Commission History Modal */}
      <Modal
        isOpen={!!historyBarber}
        onClose={() => setHistoryBarber(null)}
        title={tx("سجل تعديلات نسبة العمولة: {0}", getLocalizedName(historyBarber))}
        description={tx("أرشيف تاريخي كامل لكل تغيير طرأ على عمولة هذا الحلاق")}
      >
        <div className="space-y-4">
          <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-400">{tx("النسبة المعتمدة حالياً:")}</span>
            <span className="text-base font-bold text-amber-400">
              {historyBarber?.commission_rate}%
            </span>
          </div>

          {historyLoading ? (
            <div className="py-6 text-center text-slate-500 text-sm">{tx("جاري تحميل السجل...")}</div>
          ) : !historyData || historyData.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">
              {tx("لم يتم تعديل النسبة منذ إنشاء الحساب (النسبة أصلية 100%).")}
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {historyData.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs flex justify-between items-center">
                  <div>
                    <span className="text-slate-400 block">{formatDateArabic(h.changed_at)}</span>
                    <span className="text-slate-500 text-[11px]">{h.notes || tx("تعديل بواسطة صاحب المحل")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 line-through">{h.old_rate}%</span>
                    <span className="text-amber-400 font-bold">← {h.new_rate}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              onClick={() => setHistoryBarber(null)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إغلاق")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
