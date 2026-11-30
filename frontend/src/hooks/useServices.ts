import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import apiClient from '../api/client'
import type { Service } from '../types'

import { tx } from '../i18n'
export const useServices = (includeInactive = false) => {
  return useQuery<Service[]>({
    queryKey: ['services', { includeInactive }],
    queryFn: async () => {
      const { data } = await apiClient.get('/services', {
        params: { include_inactive: includeInactive ? 'true' : 'false' }
      })
      return data || []
    },
  })
}

export const useCreateService = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { name: string; name_ar?: string; price: number; duration_minutes?: number }) => {
      const { data } = await apiClient.post('/services', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      toast.success(tx("تمت إضافة الخدمة بنجاح"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إضافة الخدمة"))
    },
  })
}

export const useUpdateService = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...payload }: { id: string; name?: string; name_ar?: string; price?: number; duration_minutes?: number; is_active?: boolean }) => {
      const { data } = await apiClient.put(`/services/${id}`, payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      toast.success(tx("تم تحديث الخدمة"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في تحديث الخدمة"))
    },
  })
}

export const useDeleteService = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await apiClient.delete(`/services/${id}`)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      toast.success(tx("تم إلغاء تفعيل الخدمة"))
    },
    onError: (err: any) => {
      toast.error(err?.message || tx("فشل في إلغاء تفعيل الخدمة"))
    },
  })
}
