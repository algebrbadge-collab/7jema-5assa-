import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import apiClient from '../api/client'
import type { Transaction, TransactionFormData } from '../types'

import { tx } from '../i18n'
interface TransactionFilters {
  barber_id?: string
  start_date?: string
  end_date?: string
  payment_method?: string
  page?: number
  limit?: number
}

export const useTransactions = (filters: TransactionFilters = {}) => {
  return useQuery<{ data: Transaction[]; total: number }>({
    queryKey: ['transactions', filters],
    queryFn: async () => {
      const { data } = await apiClient.get('/transactions', { params: filters })
      return data
    },
  })
}

export const useCreateTransaction = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (formData: TransactionFormData) => {
      const { data } = await apiClient.post('/transactions', formData, {
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['settlements'] })
      toast.success(tx("تمت إضافة المعاملة بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إضافة المعاملة"))
    },
  })
}

export const useVoidTransaction = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { data } = await apiClient.patch(`/transactions/${id}/void`, { reason })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(tx("تم إلغاء المعاملة"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إلغاء المعاملة"))
    },
  })
}
