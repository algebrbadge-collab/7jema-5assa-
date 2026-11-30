export interface Barber {
  id: string
  name: string
  name_ar: string
  phone?: string
  commission_rate: number
  is_active: boolean
  created_at: string
}

export interface CommissionHistory {
  id: string
  barber_id: string
  old_rate: number
  new_rate: number
  changed_at: string
  changed_by?: string
  notes?: string
}

export interface Service {
  id: string
  name: string
  name_ar: string
  price: number
  duration_minutes: number
  is_active: boolean
}

export interface Transaction {
  id: string
  barber_id: string
  barber?: Barber
  service_name_snapshot: string
  service_price_snapshot: number
  commission_rate_snapshot: number
  commission_amount: number
  shop_share: number
  payment_method: 'cash' | 'bank_transfer' | 'other'
  payment_status: 'paid' | 'unpaid' | 'partial'
  amount_collected: number
  notes?: string
  transaction_date: string
  is_void: boolean
  void_reason?: string
}

export interface Expense {
  id: string
  category_id: string
  category?: ExpenseCategory
  description: string
  amount: number
  date_incurred: string
  payment_date?: string
  payment_status: 'paid' | 'unpaid'
  payment_method?: string
  notes?: string
  is_recurring: boolean
  recurring_frequency?: 'monthly' | 'weekly' | 'yearly'
}

export interface ExpenseCategory {
  id: string
  name: string
  name_ar: string
  is_default: boolean
}

export interface BarberPayment {
  id: string
  barber_id: string
  barber?: Barber
  amount: number
  payment_method: string
  payment_date: string
  notes?: string
  reference_number: string
}

export interface Settlement {
  barber: Barber
  total_earned: number
  total_paid: number
  outstanding: number
  transaction_count: number
  payments: BarberPayment[]
}

export interface DashboardOverview {
  total_revenue: number
  total_commission_earned: number
  shop_gross_share: number
  total_expenses_incurred: number
  total_expenses_paid: number
  net_operating_profit: number
  total_collected: number
  total_paid_to_barbers: number
  outstanding_barber_commissions: number
  outstanding_expenses: number
}

export interface DashboardBarberSummary {
  barber: Barber
  barber_id?: string
  service_count: number
  total_revenue: number
  commission_earned: number
  total_paid: number
  outstanding: number
}

export interface RevenueDataPoint {
  date: string
  label: string
  revenue: number
  commission: number
  shop_share: number
}

export interface ExpenseBreakdown {
  category: string
  category_ar: string
  total: number
  percentage: number
}

export type Period = 'today' | 'week' | 'month' | 'year'

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
}

export interface ApiError {
  message: string
  code?: string
}

// Form Types
export interface BarberFormData {
  name_ar: string
  name: string
  phone?: string
  commission_rate: number
}

export interface TransactionFormData {
  barber_id: string
  service_id?: string
  service_name: string
  service_price: number
  payment_method: 'cash' | 'bank_transfer' | 'other'
  payment_status: 'paid' | 'unpaid' | 'partial'
  amount_collected: number
  notes?: string
  transaction_date: string
}

export interface ExpenseFormData {
  category_id: string
  description: string
  amount: number
  date_incurred: string
  payment_status: 'paid' | 'unpaid'
  payment_method?: string
  notes?: string
  is_recurring: boolean
  recurring_frequency?: 'monthly' | 'weekly' | 'yearly'
}

export interface PaymentFormData {
  barber_id: string
  amount: number
  payment_method: string
  payment_date: string
  notes?: string
}
