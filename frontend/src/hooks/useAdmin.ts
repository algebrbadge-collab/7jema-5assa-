import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { apiClient } from '../api/client'
import { tx } from '../i18n'

export function useAdminOverview() {
  return useQuery({
    queryKey: ['admin-overview'],
    queryFn: async () => {
      const { data } = await apiClient.get('/admin/overview')
      return data
    },
    refetchInterval: 30_000,
  })
}

export function useAdminAccounts(filters: {
  search?: string
  role?: string
  status?: string
  sort?: string
  limit?: number
  offset?: number
}) {
  return useQuery({
    queryKey: ['admin-accounts', filters],
    queryFn: async () => {
      const res: any = await apiClient.get('/admin/accounts', { params: filters })
      return { rows: res.data || [], meta: res.meta || { total: 0 } }
    },
  })
}

export function useAdminAccountDossier(userId: string | null) {
  return useQuery({
    queryKey: ['admin-account-dossier', userId],
    queryFn: async () => {
      const { data } = await apiClient.get(`/admin/accounts/${userId}`)
      return data
    },
    enabled: Boolean(userId),
  })
}

export function useAdminSessions(filters: {
  status?: string
  role?: string
  search?: string
  limit?: number
}) {
  return useQuery({
    queryKey: ['admin-sessions', filters],
    queryFn: async () => {
      const res: any = await apiClient.get('/admin/sessions', { params: filters })
      return { rows: res.data || [], meta: res.meta || { total: 0 } }
    },
    refetchInterval: 20_000,
  })
}

export function useAdminActivity(filters: {
  category?: string
  role?: string
  search?: string
  date_from?: string
  date_to?: string
  limit?: number
}) {
  return useQuery({
    queryKey: ['admin-activity', filters],
    queryFn: async () => {
      const res: any = await apiClient.get('/admin/activity', { params: filters })
      return { rows: res.data || [], meta: res.meta || { total: 0 } }
    },
    refetchInterval: 20_000,
  })
}

export function useAdminShops() {
  return useQuery({
    queryKey: ['admin-shops'],
    queryFn: async () => {
      const { data } = await apiClient.get('/admin/shops')
      return data || []
    },
  })
}

export function useAdminDataExplorer() {
  return useQuery({
    queryKey: ['admin-data'],
    queryFn: async () => {
      const { data } = await apiClient.get('/admin/data')
      return data
    },
  })
}

export function useBanAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, reason, duration_hours }: { id: string; reason: string; duration_hours?: number | null }) => {
      const res = await apiClient.post(`/admin/accounts/${id}/ban`, { reason, duration_hours })
      return res.data
    },
    onSuccess: (_data, vars) => {
      toast.success(tx('تم حظر الحساب وإنهاء جلساته بنجاح'))
      qc.invalidateQueries({ queryKey: ['admin-accounts'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      qc.invalidateQueries({ queryKey: ['admin-sessions'] })
      qc.invalidateQueries({ queryKey: ['admin-activity'] })
      qc.invalidateQueries({ queryKey: ['admin-data'] })
      qc.invalidateQueries({ queryKey: ['admin-account-dossier', vars.id] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل حظر الحساب'))
    },
  })
}

export function useUnbanAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.post(`/admin/accounts/${id}/unban`)
      return res.data
    },
    onSuccess: (_data, id) => {
      toast.success(tx('تم رفع الحظر عن الحساب بنجاح'))
      qc.invalidateQueries({ queryKey: ['admin-accounts'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      qc.invalidateQueries({ queryKey: ['admin-activity'] })
      qc.invalidateQueries({ queryKey: ['admin-data'] })
      qc.invalidateQueries({ queryKey: ['admin-account-dossier', id] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل رفع الحظر'))
    },
  })
}

export function useForceLogoutAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.post(`/admin/accounts/${id}/force-logout`)
      return res.data
    },
    onSuccess: (_data, id) => {
      toast.success(tx('تم إنهاء جميع جلسات الحساب بنجاح'))
      qc.invalidateQueries({ queryKey: ['admin-accounts'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      qc.invalidateQueries({ queryKey: ['admin-sessions'] })
      qc.invalidateQueries({ queryKey: ['admin-activity'] })
      qc.invalidateQueries({ queryKey: ['admin-account-dossier', id] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل إنهاء الجلسات'))
    },
  })
}

export function useUpdateAccountModeration() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, is_verified, role }: { id: string; is_verified?: boolean; role?: string }) => {
      const res = await apiClient.patch(`/admin/accounts/${id}`, { is_verified, role })
      return res.data
    },
    onSuccess: (_data, vars) => {
      toast.success(tx('تم تحديث بيانات الحساب بنجاح'))
      qc.invalidateQueries({ queryKey: ['admin-accounts'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      qc.invalidateQueries({ queryKey: ['admin-account-dossier', vars.id] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل تحديث الحساب'))
    },
  })
}

export function useRevokeSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (sessionId: string) => {
      const res = await apiClient.post(`/admin/sessions/${sessionId}/revoke`)
      return res.data
    },
    onSuccess: () => {
      toast.success(tx('تم إنهاء الجلسة بنجاح'))
      qc.invalidateQueries({ queryKey: ['admin-sessions'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      qc.invalidateQueries({ queryKey: ['admin-accounts'] })
      qc.invalidateQueries({ queryKey: ['admin-account-dossier'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل إنهاء الجلسة'))
    },
  })
}

export function useSuspendShop() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await apiClient.post(`/admin/shops/${id}/suspend`, { reason })
      return res.data
    },
    onSuccess: () => {
      toast.success(tx('تم تعليق الصالون وإنهاء جلسات طاقمه'))
      qc.invalidateQueries({ queryKey: ['admin-shops'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      qc.invalidateQueries({ queryKey: ['admin-sessions'] })
      qc.invalidateQueries({ queryKey: ['admin-accounts'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل تعليق الصالون'))
    },
  })
}

export function useActivateShop() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.post(`/admin/shops/${id}/activate`)
      return res.data
    },
    onSuccess: () => {
      toast.success(tx('تم إعادة تفعيل الصالون بنجاح'))
      qc.invalidateQueries({ queryKey: ['admin-shops'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
    },
    onError: (err: any) => {
      toast.error(err?.message || tx('فشل تفعيل الصالون'))
    },
  })
}
