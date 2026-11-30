import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format } from 'date-fns'
import { ar, enUS, fr } from 'date-fns/locale'

import { tx, getI18nLocale } from '../i18n'
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const formatTND = (amount: number): string => {
  if (isNaN(amount) || amount === null || amount === undefined) amount = 0
  let symbol = tx("د.ت")
  try {
    const loc = getI18nLocale()
    if (loc === 'en') symbol = 'TND'
    else if (loc === 'fr') symbol = 'DT'
  } catch {}
  return `${amount.toFixed(3)} ${symbol}`
}

export const formatDate = (dateStr: string): string => {
  try {
    return format(new Date(dateStr), 'dd/MM/yyyy')
  } catch {
    return dateStr
  }
}

export const formatDateTime = (dateStr: string): string => {
  try {
    return format(new Date(dateStr), 'dd/MM/yyyy HH:mm')
  } catch {
    return dateStr
  }
}

export const formatDateArabic = (dateStr: string): string => {
  try {
    const loc = getI18nLocale()
    return format(new Date(dateStr), 'dd MMMM yyyy', { locale: loc === 'en' ? enUS : loc === 'fr' ? fr : ar })
  } catch {
    return dateStr
  }
}

export const paymentMethodLabel = (method: string, locale?: string): string => {
  const loc = locale || getI18nLocale() || 'ar'
  if (loc === 'en') {
    const map: Record<string, string> = { cash: 'Cash', bank_transfer: 'Bank Transfer', other: 'Other' }
    return map[method] || method
  }
  if (loc === 'fr') {
    const map: Record<string, string> = { cash: 'Espèces', bank_transfer: 'Virement bancaire', other: 'Autre' }
    return map[method] || method
  }
  if (loc === 'ar-TN') {
    const map: Record<string, string> = { cash: tx("كاش"), bank_transfer: tx("فرمون بنكي"), other: tx("أخرى") }
    return map[method] || method
  }
  const map: Record<string, string> = {
    cash: tx("نقداً"),
    bank_transfer: tx("تحويل بنكي"),
    other: tx("أخرى"),
  }
  return map[method] || method
}

export const paymentStatusLabel = (status: string, locale?: string): string => {
  const loc = locale || getI18nLocale() || 'ar'
  if (loc === 'en') {
    const map: Record<string, string> = { paid: 'Paid', unpaid: 'Unpaid', partial: 'Partial' }
    return map[status] || status
  }
  if (loc === 'fr') {
    const map: Record<string, string> = { paid: 'Payé', unpaid: 'Impayé', partial: 'Partiel' }
    return map[status] || status
  }
  if (loc === 'ar-TN') {
    const map: Record<string, string> = { paid: tx("خالص"), unpaid: tx("موش خالص"), partial: tx("شوية شوية") }
    return map[status] || status
  }
  const map: Record<string, string> = {
    paid: tx("مدفوع"),
    unpaid: tx("غير مدفوع"),
    partial: tx("جزئي"),
  }
  return map[status] || status
}

export const recurringLabel = (freq: string, locale?: string): string => {
  const loc = locale || getI18nLocale() || 'ar'
  if (loc === 'en') {
    const map: Record<string, string> = { monthly: 'Monthly', weekly: 'Weekly', yearly: 'Yearly' }
    return map[freq] || freq
  }
  if (loc === 'fr') {
    const map: Record<string, string> = { monthly: 'Mensuel', weekly: 'Hebdomadaire', yearly: 'Annuel' }
    return map[freq] || freq
  }
  if (loc === 'ar-TN') {
    const map: Record<string, string> = { monthly: tx("شهري"), weekly: tx("جمعي"), yearly: tx("سنوي") }
    return map[freq] || freq
  }
  const map: Record<string, string> = {
    monthly: tx("شهري"),
    weekly: tx("أسبوعي"),
    yearly: tx("سنوي"),
  }
  return map[freq] || freq
}

export const getTodayISO = (): string => {
  return new Date().toISOString().split('T')[0]
}

export const getPercentChange = (current: number, previous: number): number => {
  if (previous === 0) return current > 0 ? 100 : 0
  return ((current - previous) / previous) * 100
}

export const getLocalizedName = (
  item: { name?: string; name_ar?: string } | null | undefined,
  locale?: string
): string => {
  if (!item) return ''
  const currentLocale = locale || getI18nLocale() || 'ar'
  if (currentLocale === 'en' || currentLocale === 'fr') {
    return item.name || item.name_ar || ''
  }
  return item.name_ar || item.name || ''
}
