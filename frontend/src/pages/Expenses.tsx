import React, { useState } from 'react'
import {
  Receipt, Plus, CheckCircle2, AlertCircle, RefreshCw, ChevronDown, Check,
  X, Tag
} from 'lucide-react'
import {
  useExpenses,
  useExpenseCategories,
  useCreateExpense,
  useMarkExpensePaid,
  useVoidExpense,
  useCreateCategory,
  useGenerateRecurringExpenses,
} from '../hooks/useExpenses'
import { Modal } from '../components/ui/Modal'
import { Badge } from '../components/ui/Badge'
import { StatCard } from '../components/ui/StatCard'
import { formatTND, formatDate, paymentMethodLabel, cn, getLocalizedName } from '../lib/utils'
import type { Expense, ExpenseFormData } from '../types'

import { tx } from '../i18n'
export const Expenses: React.FC = () => {
  const [selectedCatId, setSelectedCatId] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')

  const { data: expensesList, isLoading } = useExpenses({
    category_id: selectedCatId || undefined,
    status: statusFilter || undefined,
  })
  const { data: categories } = useExpenseCategories()

  const createExpenseMutation = useCreateExpense()
  const markPaidMutation = useMarkExpensePaid()
  const voidMutation = useVoidExpense()
  const createCategoryMutation = useCreateCategory()
  const generateRecurringMutation = useGenerateRecurringExpenses()

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isAddCatOpen, setIsAddCatOpen] = useState(false)
  const [markPaidExpense, setMarkPaidExpense] = useState<Expense | null>(null)
  const [payMethod, setPayMethod] = useState<'cash' | 'bank_transfer' | 'other'>('cash')

  // Expense form
  const [formData, setFormData] = useState<ExpenseFormData>({
    category_id: '',
    description: '',
    amount: 0,
    date_incurred: new Date().toISOString().slice(0, 10),
    payment_status: 'paid',
    payment_method: 'cash',
    notes: '',
    is_recurring: false,
    recurring_frequency: 'monthly',
  })

  // Category form
  const [catName, setCatName] = useState('')
  const [catColor, setCatColor] = useState('#237f97')

  const expenses: any[] = Array.isArray(expensesList) ? expensesList : (expensesList as any)?.data || []

  // Metrics
  const totalIncurred = expenses.filter(e => e.status !== 'void').reduce((acc, e) => acc + (Number(e.amount) || 0), 0)
  const totalPaid = expenses.filter(e => e.status === 'paid').reduce((acc, e) => acc + (Number(e.amount) || 0), 0)
  const totalOutstanding = expenses.filter(e => e.status === 'pending' || e.payment_status === 'unpaid').reduce((acc, e) => acc + (Number(e.amount) || 0), 0)

  const handleOpenAdd = () => {
    const firstCat = (categories || [])[0]
    setFormData({
      category_id: firstCat ? firstCat.id : '',
      description: '',
      amount: 0,
      date_incurred: new Date().toISOString().slice(0, 10),
      payment_status: 'paid',
      payment_method: 'cash',
      notes: '',
      is_recurring: false,
      recurring_frequency: 'monthly',
    })
    setIsAddOpen(true)
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.description || formData.amount <= 0) return

    const catId = formData.category_id || (categories || [])[0]?.id
    await createExpenseMutation.mutateAsync({
      ...formData,
      category_id: catId,
    })
    setIsAddOpen(false)
  }

  const handleCreateCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!catName.trim()) return
    await createCategoryMutation.mutateAsync({
      name: catName.trim(),
      color: catColor,
    })
    setCatName('')
    setIsAddCatOpen(false)
  }

  const handleConfirmPay = async () => {
    if (!markPaidExpense) return
    await markPaidMutation.mutateAsync({
      id: markPaidExpense.id,
      payment_method: payMethod,
    })
    setMarkPaidExpense(null)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div data-tour="page-header" className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-white">{tx("إدارة المصاريف التشغيلية")}</h1>
            <Badge variant="purple">{tx("المصاريف الثابتة والدورية")}</Badge>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            {tx("متابعة دقيقة لكراء الحانوت والضو والماء والسلع مع التمييز الصارم بين المصاريف المستحقة والمدفوعة")}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button data-tour="exp-recurring"
            onClick={() => generateRecurringMutation.mutate()}
            disabled={generateRecurringMutation.isPending}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition"
            title={tx("توليد مصاريف الشهر الجديد التلقائية مثل الكراء والإنترنت بدون تكرار")}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', generateRecurringMutation.isPending && 'animate-spin')} />
            <span>{tx("توليد المصاريف الدورية")}</span>
          </button>

          <button
            onClick={() => setIsAddCatOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>{tx("فئة مخصصة")}</span>
          </button>

          <button data-tour="exp-add"
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-gray-950 font-bold hover:brightness-110 shadow-lg transition-all text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{tx("تسجيل مصروف")}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div data-tour="exp-kpis" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label={tx("إجمالي المصاريف المسجلة")}
          value={formatTND(totalIncurred)}
          icon={<Receipt className="w-5 h-5" />}
          color="amber"
          subtitle={tx("مجموع كل التكاليف التشغيلية")}
        />
        <StatCard
          label={tx("المصاريف المدفوعة فعلياً")}
          value={formatTND(totalPaid)}
          icon={<CheckCircle2 className="w-5 h-5" />}
          color="green"
          subtitle={tx("خرجت بالفعل من السيولة النقدية")}
        />
        <StatCard
          label={tx("مصاريف معلقة غير مدفوعة")}
          value={formatTND(totalOutstanding)}
          icon={<AlertCircle className="w-5 h-5" />}
          color="red"
          subtitle={tx("التزامات واجبة السداد على المحل")}
        />
      </div>

      {/* Filters Bar */}
      <div data-tour="exp-filters" className="p-4 rounded-xl bg-ink-800 border border-ink-600 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Category filter */}
          <div className="relative">
            <select
              value={selectedCatId}
              onChange={(e) => setSelectedCatId(e.target.value)}
              className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs font-semibold focus:border-amber-500 outline-none appearance-none ps-8 cursor-pointer"
            >
              <option value="">{tx("جميع الفئات")}</option>
              {(categories || []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {getLocalizedName(cat)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute end-2.5 top-3 pointer-events-none" />
          </div>

          {/* Status filter */}
          <div className="flex gap-1 p-1 bg-slate-900 rounded-xl border border-slate-700 text-xs">
            <button
              onClick={() => setStatusFilter('')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition',
                statusFilter === '' ? 'bg-amber-500 text-gray-950 font-bold' : 'text-slate-400 hover:text-white'
              )}
            >
              {tx("الكل")}
            </button>
            <button
              onClick={() => setStatusFilter('paid')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition',
                statusFilter === 'paid' ? 'bg-emerald-500 text-gray-950 font-bold' : 'text-slate-400 hover:text-white'
              )}
            >
              {tx("المدفوع")}
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={cn(
                'px-3 py-1.5 rounded-lg transition',
                statusFilter === 'pending' ? 'bg-red-500 text-[#ffffff] font-bold' : 'text-slate-400 hover:text-white'
              )}
            >
              {tx("المعلق")}
            </button>
          </div>
        </div>

        <span className="text-xs text-slate-400">
          {tx("عدد الفواتير:")} <span className="font-bold text-white">{expenses.length}</span>
        </span>
      </div>

      {/* Expenses Table */}
      <div data-tour="exp-table" className="bg-ink-800 rounded-2xl border border-ink-600 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="bg-slate-900/60 border-b border-ink-600 text-slate-400 font-semibold uppercase">
                <th className="py-3 px-4">{tx("التاريخ")}</th>
                <th className="py-3 px-4">{tx("الوصف")}</th>
                <th className="py-3 px-4">{tx("الفئة")}</th>
                <th className="py-3 px-4">{tx("المبلغ")}</th>
                <th className="py-3 px-4">{tx("طريقة الدفع")}</th>
                <th className="py-3 px-4">{tx("نوع المصروف")}</th>
                <th className="py-3 px-4">{tx("الحالة")}</th>
                <th className="py-3 px-4 text-center">{tx("إجراءات")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-600/60">
              {isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={8} className="py-4 px-4">
                      <div className="h-6 bg-slate-800 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <Receipt className="w-8 h-8 mx-auto text-slate-600 mb-2" />
                    <p className="text-sm">{tx("لا توجد مصاريف مسجلة")}</p>
                  </td>
                </tr>
              ) : (
                expenses.map((exp: any) => {
                  const isPaid = exp.status === 'paid' || exp.payment_status === 'paid'
                  const isVoid = exp.status === 'void'
                  const catName = getLocalizedName(exp.expense_categories) || exp.category?.name_ar || tx("مصروف عام")

                  return (
                    <tr
                      key={exp.id}
                      className={cn(
                        'hover:bg-white/[0.02] transition',
                        isVoid && 'opacity-40 bg-red-500/[0.02]'
                      )}
                    >
                      <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                        {formatDate(exp.expense_date || exp.date_incurred || exp.created_at)}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-white">
                        {exp.description}
                        {exp.notes && (
                          <span className="block text-[11px] text-slate-500 font-normal mt-0.5">{exp.notes}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 font-medium text-[11px]">
                          {catName}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-red-400 whitespace-nowrap text-sm">
                        {formatTND(Number(exp.amount) || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {paymentMethodLabel(exp.payment_method)}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {exp.is_recurring ? (
                          <Badge variant="info">{tx("شهري دوري")}</Badge>
                        ) : (
                          <span className="text-slate-500">{tx("مباشر")}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {isVoid ? (
                          <Badge variant="danger">{tx("ملغي")}</Badge>
                        ) : isPaid ? (
                          <Badge variant="success">{tx("مدفوع")}</Badge>
                        ) : (
                          <Badge variant="warning">{tx("غير مدفوع")}</Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {!isPaid && !isVoid && (
                            <button
                              onClick={() => setMarkPaidExpense(exp)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 font-semibold text-[11px] flex items-center gap-1 transition"
                            >
                              <Check className="w-3 h-3" />
                              <span>{tx("تسديد")}</span>
                            </button>
                          )}
                          {!isVoid && (
                            <button
                              onClick={() => {
                                const reason = prompt(tx("سبب إلغاء المصروف:"))
                                if (reason) voidMutation.mutate({ id: exp.id, reason })
                              }}
                              title={tx("إلغاء المصروف")}
                              className="p-1 rounded-lg text-slate-500 hover:text-red-400 transition"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title={tx("تسجيل مصروف تشغيلي")}
        description={tx("تسجيل نفقة جديدة مع تحديد الفئة وطريقة وحالة الدفع")}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("وصف المصروف *")}
            </label>
            <input
              type="text"
              required
              placeholder={tx("مثال: فاتورة كراء المحل، شراء كولونيا...")}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm focus:border-amber-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {tx("الفئة *")}
              </label>
              <select
                required
                value={formData.category_id}
                onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
              >
                {(categories || []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {getLocalizedName(cat)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {tx("المبلغ بالدينار التونسي (د.ت) *")}
              </label>
              <input
                type="number"
                step="0.100"
                min="0.100"
                required
                value={formData.amount || ''}
                onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-red-400 font-bold text-base focus:border-amber-500 outline-none"
                dir="ltr"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {tx("تاريخ الاستحقاق")}
              </label>
              <input
                type="date"
                required
                value={formData.date_incurred}
                onChange={(e) => setFormData({ ...formData, date_incurred: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {tx("حالة الدفع")}
              </label>
              <select
                value={formData.payment_status}
                onChange={(e) => setFormData({ ...formData, payment_status: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
              >
                <option value="paid">{tx("مدفوع الآن (خصم من الصندوق)")}</option>
                <option value="unpaid">{tx("غير مدفوع (التزام معلق)")}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("طريقة الدفع")}
            </label>
            <select
              value={formData.payment_method}
              onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
            >
              <option value="cash">{tx("نقداً (Espèce)")}</option>
              <option value="bank_transfer">{tx("تحويل بنكي (Virement)")}</option>
              <option value="other">{tx("أخرى")}</option>
            </select>
          </div>

          {/* Recurring Toggle */}
          <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-white block">{tx("مصروف دوري متكرر (شهرياً)")}</span>
              <span className="text-[11px] text-slate-500">{tx("مثل كراء الحانوت، الضو، اشتراك الإنترنت")}</span>
            </div>
            <input
              type="checkbox"
              checked={formData.is_recurring}
              onChange={(e) => setFormData({ ...formData, is_recurring: e.target.checked })}
              className="w-4 h-4 accent-amber-500 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">{tx("ملاحظات")}</label>
            <input
              type="text"
              placeholder={tx("رقم الفاتورة أو ملاحظات...")}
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
              disabled={createExpenseMutation.isPending || formData.amount <= 0}
              className="px-5 py-2 rounded-xl bg-amber-500 text-gray-950 text-sm font-bold hover:brightness-110 shadow-lg transition disabled:opacity-50"
            >
              {createExpenseMutation.isPending ? tx("جاري الحفظ...") : tx("حفظ المصروف")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Custom Category Modal */}
      <Modal
        isOpen={isAddCatOpen}
        onClose={() => setIsAddCatOpen(false)}
        title={tx("إضافة فئة مصاريف مخصصة")}
        description={tx("أنشئ فئة جديدة لتصنيف مصاريف الحانوت بدقة")}
      >
        <form onSubmit={handleCreateCatSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("اسم الفئة (بالعربية) *")}
            </label>
            <input
              type="text"
              required
              placeholder={tx("مثال: دعاية وإشهار، ضيافة الزبائن...")}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm focus:border-amber-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("لون الفئة في المخططات")}
            </label>
            <div className="flex gap-2">
              {['#cf3e2c', '#2a449f', '#3656bd', '#2b8c55', '#237f97', '#8150b6', '#9b6ecd'].map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setCatColor(c)}
                  className={cn(
                    'w-7 h-7 rounded-full border-2 transition',
                    catColor === c ? 'border-white scale-110' : 'border-transparent'
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddCatOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={createCategoryMutation.isPending || !catName.trim()}
              className="px-5 py-2 rounded-xl bg-amber-500 text-gray-950 text-sm font-bold hover:bg-amber-600 transition disabled:opacity-50"
            >
              {tx("حفظ الفئة")}
            </button>
          </div>
        </form>
      </Modal>

      {/* Mark As Paid Modal */}
      <Modal
        isOpen={!!markPaidExpense}
        onClose={() => setMarkPaidExpense(null)}
        title={tx("تسديد مصروف معلق")}
        description={tx("تسجيل دفع المصروف وخصمه من السيولة النقدية")}
      >
        <div className="space-y-4">
          <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-xs space-y-1">
            <p className="font-bold text-white text-sm">{markPaidExpense?.description}</p>
            <p className="text-red-400 font-bold text-base">{formatTND(Number(markPaidExpense?.amount) || 0)}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("طريقة التسديد *")}
            </label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
            >
              <option value="cash">{tx("نقداً من الصندوق (Cash)")}</option>
              <option value="bank_transfer">{tx("تحويل بنكي (Virement)")}</option>
              <option value="other">{tx("أخرى")}</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMarkPaidExpense(null)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="button"
              onClick={handleConfirmPay}
              disabled={markPaidMutation.isPending}
              className="px-5 py-2 rounded-xl bg-emerald-500 text-gray-950 text-sm font-bold hover:bg-emerald-600 transition"
            >
              {markPaidMutation.isPending ? tx("جاري التسديد...") : tx("تأكيد التسديد")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
