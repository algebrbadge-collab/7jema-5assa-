import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import apiClient from '../api/client'
import type { Barber, BarberFormData, CommissionHistory } from '../types'

import { tx } from '../i18n'
export const useBarbers = (activeOnly = false) => {
  return useQuery<Barber[]>({
    queryKey: ['barbers', { activeOnly }],
    queryFn: async () => {
      const { data } = await apiClient.get('/barbers', {
        params: activeOnly ? { is_active: true } : {},
      })
      return data
    },
  })
}

export const useBarber = (id: string) => {
  return useQuery<Barber>({
    queryKey: ['barbers', id],
    queryFn: async () => {
      const { data } = await apiClient.get(`/barbers/${id}`)
      return data
    },
    enabled: !!id,
  })
}

export const useBarberCommissionHistory = (barberId: string) => {
  return useQuery<CommissionHistory[]>({
    queryKey: ['barbers', barberId, 'commission-history'],
    queryFn: async () => {
      const { data } = await apiClient.get(`/barbers/${barberId}/commission-history`)
      return data
    },
    enabled: !!barberId,
  })
}

export const useCreateBarber = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (formData: BarberFormData) => {
      const { data } = await apiClient.post('/barbers', formData)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['barbers'] })
      toast.success(tx("تمت إضافة الحلاق بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إضافة الحلاق"))
    },
  })
}

export const useUpdateBarber = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...formData }: BarberFormData & { id: string }) => {
      const { data } = await apiClient.put(`/barbers/${id}`, formData)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['barbers'] })
      toast.success(tx("تم تحديث بيانات الحلاق"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في تحديث البيانات"))
    },
  })
}

export const useDeactivateBarber = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await apiClient.patch(`/barbers/${id}/deactivate`)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['barbers'] })
      toast.success(tx("تم تعطيل الحلاق"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في تعطيل الحلاق"))
    },
  })
}
