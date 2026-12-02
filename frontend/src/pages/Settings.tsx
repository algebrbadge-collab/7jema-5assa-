import React, { useEffect, useState } from 'react'
import {
  Settings as SettingsIcon, Scissors, Plus, Edit3, Trash2,
  Database, Clock, Save
} from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import apiClient from '../api/client'
import { Modal } from '../components/ui/Modal'
import { Badge } from '../components/ui/Badge'
import { formatTND, getLocalizedName } from '../lib/utils'
import toast from 'react-hot-toast'
import type { Service } from '../types'
import { useAuth } from '../contexts/AuthContext'

import { tx } from '../i18n'
export const Settings: React.FC = () => {
  const queryClient = useQueryClient()
  const { shop, refreshMe } = useAuth()

  // Fetch Services
  const { data: services, isLoading: servicesLoading, isError: servicesError } = useQuery<Service[]>({
    queryKey: ['services'],
    queryFn: async () => {
      const { data } = await apiClient.get('/services')
      return data
    }
  })

  const { data: health, isError: healthError } = useQuery<{ status: string; database: string }>({
    queryKey: ['health'],
    queryFn: async () => {
      const { data } = await apiClient.get('/health')
      return data
    },
    refetchInterval: 30000,
  })

  // Shop Info State
  const [shopName, setShopName] = useState(shop?.name || '')
  const [shopNameAr, setShopNameAr] = useState(shop?.name_ar || '')
  const [shopPhone, setShopPhone] = useState(shop?.phone || '')
  const [shopAddress, setShopAddress] = useState(shop?.address || '')
  const [savingShop, setSavingShop] = useState(false)

  useEffect(() => {
    setShopName(shop?.name || '')
    setShopNameAr(shop?.name_ar || '')
    setShopPhone(shop?.phone || '')
    setShopAddress(shop?.address || '')
  }, [shop])

  // Service Modal State
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [serviceForm, setServiceForm] = useState({
    name: '',
    name_ar: '',
    price: 15.000,
    duration_minutes: 30,
  })

  // Create / Update Service Mutation
  const saveServiceMutation = useMutation({
    mutationFn: async (payload: { name: string; name_ar: string; price: number; duration_minutes: number }) => {
      if (editingService) {
        return apiClient.put(`/services/${editingService.id}`, payload)
      } else {
        return apiClient.post('/services', payload)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      toast.success(editingService ? tx("تم تحديث الخدمة") : tx("تمت إضافة الخدمة بنجاح"))
      setIsServiceModalOpen(false)
      setEditingService(null)
    },
    onError: (error) => {
      toast.error((error as { message?: string })?.message || tx("حدث خطأ أثناء حفظ الخدمة"))
    }
  })

  const deleteServiceMutation = useMutation({
    mutationFn: async (service: Service) => apiClient.delete(`/services/${service.id}`),
    onSuccess: (_data, service) => {
      queryClient.invalidateQueries({ queryKey: ['services'] })
      toast.success(tx("تم إيقاف خدمة {0}", getLocalizedName(service)))
    },
    onError: (error) => {
      toast.error((error as { message?: string })?.message || tx("تعذر إيقاف الخدمة"))
    },
  })

  const openAddService = () => {
    setEditingService(null)
    setServiceForm({ name: '', name_ar: '', price: 15.000, duration_minutes: 30 })
    setIsServiceModalOpen(true)
  }

  const openEditService = (svc: Service) => {
    setEditingService(svc)
    setServiceForm({
      name: svc.name,
      name_ar: getLocalizedName(svc),
      price: svc.price,
      duration_minutes: svc.duration_minutes || 30,
    })
    setIsServiceModalOpen(true)
  }

  const handleServiceSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!serviceForm.name.trim() || !serviceForm.name_ar.trim() || serviceForm.price <= 0) return

    saveServiceMutation.mutate({
      name: serviceForm.name.trim(),
      name_ar: serviceForm.name_ar.trim(),
      price: serviceForm.price,
      duration_minutes: serviceForm.duration_minutes,
    })
  }

  const handleShopSave = async () => {
    if (!shopName.trim() || !shopNameAr.trim()) {
      toast.error(tx("يرجى إدخال اسم الصالون باللغتين"))
      return
    }

    try {
      setSavingShop(true)
      await apiClient.put('/auth/shop-profile', {
        name: shopName.trim(),
        name_ar: shopNameAr.trim(),
        phone: shopPhone.trim(),
        address: shopAddress.trim(),
      })
      await refreshMe()
      toast.success(tx("تم حفظ بيانات الصالون"))
    } catch (error) {
      toast.error((error as { message?: string })?.message || tx("تعذر حفظ بيانات الصالون"))
    } finally {
      setSavingShop(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
      {/* Header */}
      <div data-tour="page-header">
        <div className="flex items-center gap-2">
          <SettingsIcon className="w-5 h-5 text-amber-400" />
          <h1 className="text-xl font-bold text-white">{tx("إعدادات المحل والخدمات")}</h1>
          <Badge variant="neutral">{tx("لوحة التحكم الإدارية")}</Badge>
        </div>
        <p className="text-slate-400 text-sm mt-1">
          {tx("إدارة قائمة الخدمات والأسعار، بيانات الصالون، وإعدادات النظام المالي")}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left: Services Catalog (2 cols) */}
        <div data-tour="settings-services" className="md:col-span-2 space-y-4">
          <div className="bg-ink-800 rounded-2xl border border-ink-600 p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-[#ffffff] text-base">{tx("دليل الخدمات والأسعار المعتمدة")}</h3>
                <p className="text-slate-400 text-xs mt-0.5">{tx("الأسعار الافتراضية بالدينار والمليم التونسي")}</p>
              </div>

              <button data-tour="settings-add-service"
                onClick={openAddService}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-gray-950 font-bold text-xs hover:bg-amber-400 transition"
              >
                <Plus className="w-4 h-4" />
                <span>{tx("إضافة خدمة")}</span>
              </button>
            </div>

            {/* Services List */}
            <div className="divide-y divide-slate-800">
              {servicesLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="py-4 h-12 bg-slate-800 rounded animate-pulse" />
                ))
              ) : servicesError ? (
                <p className="py-6 text-center text-sm text-red-400">{tx("تعذر تحميل الخدمات. تحقق من الاتصال ثم أعد المحاولة.")}</p>
              ) : (services || []).length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">{tx("لا توجد خدمات مضافة بعد. أضف أول خدمة للبدء.")}</p>
              ) : (services || []).map((svc) => (
                <div key={svc.id} className="py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400">
                      <Scissors className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-[#ffffff] text-sm">{getLocalizedName(svc)}</h4>
                      {svc.name && svc.name_ar && svc.name !== svc.name_ar && (
                        <span className="block text-slate-500 text-xs mt-0.5" dir="auto">{svc.name}</span>
                      )}
                      <span className="text-slate-400 text-xs flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-slate-500" />
                        {svc.duration_minutes || 30} {tx("دقيقة")}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="font-bold text-emerald-400 text-base" dir="ltr">
                      {formatTND(svc.price)}
                    </span>
                    <button
                      onClick={() => openEditService(svc)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                      title={tx("تعديل الخدمة")}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(tx("إيقاف خدمة \"{0}\"؟ لن تُحذف المعاملات السابقة.", getLocalizedName(svc)))) {
                          deleteServiceMutation.mutate(svc)
                        }
                      }}
                      disabled={deleteServiceMutation.isPending}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition disabled:opacity-50"
                      title={tx("إيقاف الخدمة")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Shop Info & Database Status */}
        <div className="space-y-4">
          {/* Shop Profile Card */}
          <div data-tour="settings-shop" className="bg-ink-800 rounded-2xl border border-ink-600 p-5 shadow-xl space-y-4">
            <h3 className="font-bold text-white text-sm border-b border-slate-800 pb-2">{tx("بيانات الصالون")}</h3>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">{tx("اسم الصالون (English)")}</label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                maxLength={120}
                dir="auto"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">{tx("اسم الصالون (العربية)")}</label>
              <input
                type="text"
                value={shopNameAr}
                onChange={(e) => setShopNameAr(e.target.value)}
                maxLength={120}
                dir="auto"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">{tx("الهاتف")}</label>
              <input
                type="tel"
                value={shopPhone}
                onChange={(e) => setShopPhone(e.target.value)}
                maxLength={40}
                autoComplete="tel"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-amber-500"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">{tx("العنوان")}</label>
              <input
                type="text"
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                maxLength={200}
                autoComplete="street-address"
                dir="auto"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs outline-none focus:border-amber-500"
              />
            </div>

            <button
              onClick={handleShopSave}
              disabled={savingShop || !shop}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingShop ? tx("جاري الحفظ...") : tx("حفظ التغييرات")}</span>
            </button>
          </div>

          {/* Database & System Architecture Status */}
          <div className="bg-ink-800 rounded-2xl border border-ink-600 p-5 shadow-xl space-y-3">
            <h3 className="font-bold text-white text-sm border-b border-slate-800 pb-2 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-400" />
              <span>{tx("حالة النظام وقاعدة البيانات")}</span>
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center text-slate-300">
                <span>{tx("واجهة التطبيق:")}</span>
                <span className="text-slate-200 font-semibold">{tx("عربية مع بيانات صالون ثنائية اللغة")}</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>{tx("دقة المبالغ:")}</span>
                <span className="text-slate-200 font-semibold">{tx("3 خانات عشرية")}</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>{tx("قاعدة البيانات:")}</span>
                <span className={`font-bold ${!healthError && health?.database === 'connected' ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {!healthError && health?.database === 'connected' ? tx("متصلة") : healthError ? tx("غير متاحة") : tx("جارٍ التحقق")}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-500 pt-1">
                <Database className="w-3.5 h-3.5" />
                <span>{tx("يتم تحديث حالة الاتصال تلقائياً كل 30 ثانية.")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Service Modal */}
      <Modal
        isOpen={isServiceModalOpen}
        onClose={() => setIsServiceModalOpen(false)}
        title={editingService ? tx("تعديل الخدمة") : tx("إضافة خدمة جديدة")}
        description={tx("أدخل اسمي الخدمة بالعربية والإنجليزية وسعرها بالدينار التونسي")}
      >
        <form onSubmit={handleServiceSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("اسم الخدمة (English) *")}
            </label>
            <input
              type="text"
              required
              maxLength={120}
              placeholder="e.g. Classic haircut"
              value={serviceForm.name}
              onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
              dir="auto"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {tx("اسم الخدمة بالعربية *")}
            </label>
            <input
              type="text"
              required
              maxLength={120}
              placeholder={tx("مثال: حلاقة ذقن بالبخار")}
              value={serviceForm.name_ar}
              onChange={(e) => setServiceForm({ ...serviceForm, name_ar: e.target.value })}
              dir="auto"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {tx("السعر الافتراضي (د.ت) *")}
              </label>
              <input
                type="number"
                step="0.500"
                min="0.500"
                required
                value={serviceForm.price || ''}
                onChange={(e) => setServiceForm({ ...serviceForm, price: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-emerald-400 font-bold text-base focus:border-amber-500 outline-none"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {tx("المدة التقديرية (دقائق)")}
              </label>
              <input
                type="number"
                min="5"
                max="240"
                value={serviceForm.duration_minutes}
                onChange={(e) => setServiceForm({ ...serviceForm, duration_minutes: parseInt(e.target.value) || 30 })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:border-amber-500 outline-none"
                dir="ltr"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsServiceModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-sm font-semibold transition"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={saveServiceMutation.isPending || serviceForm.price <= 0}
              className="px-5 py-2 rounded-xl bg-amber-500 text-gray-950 text-sm font-bold hover:bg-amber-600 transition disabled:opacity-50"
            >
              {saveServiceMutation.isPending ? tx("جاري الحفظ...") : tx("حفظ الخدمة")}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
