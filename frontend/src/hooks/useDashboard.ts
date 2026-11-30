import { useQuery } from '@tanstack/react-query'
import apiClient from '../api/client'
import type {
  DashboardOverview,
  DashboardBarberSummary,
  RevenueDataPoint,
  ExpenseBreakdown,
  Period,
} from '../types'

export const useDashboardOverview = (period: Period) => {
  return useQuery<DashboardOverview>({
    queryKey: ['dashboard', 'overview', period],
    queryFn: async () => {
      const { data } = await apiClient.get('/dashboard/overview', { params: { period } })
      return data
    },
  })
}

export const useDashboardBarberSummary = (period: Period) => {
  return useQuery<DashboardBarberSummary[]>({
    queryKey: ['dashboard', 'barbers', period],
    queryFn: async () => {
      const { data } = await apiClient.get('/dashboard/barbers', { params: { period } })
      return data
    },
  })
}

export const useRevenueChart = (period: Period) => {
  return useQuery<RevenueDataPoint[]>({
    queryKey: ['dashboard', 'revenue-chart', period],
    queryFn: async () => {
      const { data } = await apiClient.get('/dashboard/revenue-chart', { params: { period } })
      return data
    },
  })
}

export const useExpenseBreakdown = (period: Period) => {
  return useQuery<ExpenseBreakdown[]>({
    queryKey: ['dashboard', 'expense-breakdown', period],
    queryFn: async () => {
      const { data } = await apiClient.get('/dashboard/expense-breakdown', { params: { period } })
      return data
    },
  })
}
