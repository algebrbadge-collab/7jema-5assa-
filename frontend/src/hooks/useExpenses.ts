import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import apiClient from '../api/client'
import type { Expense, ExpenseCategory, ExpenseFormData } from '../types'

import { tx } from '../i18n'
interface ExpenseFilters {
  category_id?: string
  start_date?: string
  end_date?: string
  status?: string
  payment_status?: 'paid' | 'unpaid'
  page?: number
  limit?: number
}

export const useExpenses = (filters: ExpenseFilters = {}) => {
  return useQuery<Expense[]>({
    queryKey: ['expenses', filters],
    queryFn: async () => {
      const { data } = await apiClient.get('/expenses', { params: filters })
      return data
    },
  })
}

export const useExpenseCategories = () => {
  return useQuery<ExpenseCategory[]>({
    queryKey: ['expense-categories'],
    queryFn: async () => {
      const { data } = await apiClient.get('/expenses/categories')
      return data
    },
  })
}

export const useCreateExpense = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (formData: ExpenseFormData) => {
      const { data } = await apiClient.post('/expenses', formData)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['report-pnl'] })
      queryClient.invalidateQueries({ queryKey: ['report-cashflow'] })
      toast.success(tx("تمت إضافة المصروف بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إضافة المصروف"))
    },
  })
}

export const useUpdateExpense = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...payload }: any) => {
      const { data } = await apiClient.put(`/expenses/${id}`, payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(tx("تم تحديث المصروف"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في تحديث المصروف"))
    },
  })
}

export const useMarkExpensePaid = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, payment_method }: { id: string; payment_method?: string }) => {
      const { data } = await apiClient.patch(`/expenses/${id}/mark-paid`, { payment_method })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['report-cashflow'] })
      toast.success(tx("تم تسجيل تسديد المصروف بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في تسجيل التسديد"))
    },
  })
}

export const useVoidExpense = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { data } = await apiClient.patch(`/expenses/${id}/void`, { reason })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(tx("تم إلغاء المصروف"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إلغاء المصروف"))
    },
  })
}

export const useCreateCategory = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { name: string; color?: string }) => {
      const { data } = await apiClient.post('/expenses/categories', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] })
      toast.success(tx("تمت إضافة فئة المصاريف بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إضافة الفئة"))
    },
  })
}

export const useGenerateRecurringExpenses = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post('/expenses/generate-recurring')
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(tx("تم توليد المصاريف الدورية لهذا الشهر بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في توليد المصاريف"))
    },
  })
}
