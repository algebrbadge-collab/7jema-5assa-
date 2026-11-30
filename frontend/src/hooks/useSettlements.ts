import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import apiClient from '../api/client'
import type { Settlement, BarberPayment, PaymentFormData } from '../types'

import { tx } from '../i18n'
export const useSettlements = () => {
  return useQuery<Settlement[]>({
    queryKey: ['settlements'],
    queryFn: async () => {
      const { data } = await apiClient.get('/settlements')
      return data
    },
  })
}

export const useBarberSettlement = (barberId: string) => {
  return useQuery<any>({
    queryKey: ['settlements', 'barber', barberId],
    queryFn: async () => {
      const { data } = await apiClient.get(`/settlements/barber/${barberId}`)
      return data
    },
    enabled: !!barberId,
  })
}

export const useBarberPayments = (barberId: string) => {
  return useQuery<BarberPayment[]>({
    queryKey: ['settlements', barberId, 'payments'],
    queryFn: async () => {
      const { data } = await apiClient.get(`/settlements/barber/${barberId}`)
      return data
    },
    enabled: !!barberId,
  })
}

export const useRecordPayment = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (formData: PaymentFormData) => {
      const { data } = await apiClient.post('/settlements', formData, {
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settlements'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['report-cashflow'] })
      toast.success(tx("تم تسجيل صرف الدفعة بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في تسجيل الدفعة"))
    },
  })
}
