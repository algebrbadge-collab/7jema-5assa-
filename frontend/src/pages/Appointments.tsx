import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar, Clock, CheckCircle2, XCircle, Plus, RefreshCw
} from 'lucide-react'
import toast from 'react-hot-toast'
import { apiClient } from '../api/client'
import { useAuth } from '../contexts/AuthContext'
import { useLocale } from '../contexts/LocaleContext'
import { Modal } from '../components/ui/Modal'
import { getLocalizedName } from '../lib/utils'

import { tx } from '../i18n'
export function Appointments() {
  const { user } = useAuth()
  const { direction, t, locale, formatCurrency } = useLocale()

  const [appointments, setAppointments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filterDate, setFilterDate] = useState<string>(() => new Date().toISOString().split('T')[0])
  const [filterStatus, setFilterStatus] = useState<string>('')
  const [filterBarber, setFilterBarber] = useState<string>('')

  const [barbers, setBarbers] = useState<any[]>([])
  const [services, setServices] = useState<any[]>([])

  // New appointment modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formBarber, setFormBarber] = useState('')
  const [formService, setFormService] = useState('')
  const [formDate, setFormDate] = useState(() => new Date().toISOString().split('T')[0])
  const [formTime, setFormTime] = useState('10:00')
  const [formCustomerName, setFormCustomerName] = useState('')
  const [formCustomerPhone, setFormCustomerPhone] = useState('')
  const [formNotes, setFormNotes] = useState('')

  const fetchAppointments = async () => {
    try {
      setLoading(true)
      const params: any = {}
      if (filterDate) params.date = filterDate
      if (filterStatus) params.status = filterStatus
      if (user?.role === 'barber' && user.barber_id) {
        params.barber_id = user.barber_id
      } else if (filterBarber) {
        params.barber_id = filterBarber
      }

      const res = await apiClient.get('/appointments', { params })
      setAppointments(res.data || [])
    } catch (err: any) {
      toast.error(err.message || tx("فشل تحميل قائمة المواعيد"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // Load barbers & services for filters & modal
    Promise.all([
      apiClient.get('/barbers').catch(() => ({ data: [] })),
      apiClient.get('/services').catch(() => ({ data: [] })),
    ]).then(([bRes, sRes]) => {
      setBarbers(bRes.data || [])
      setServices(sRes.data || [])
    })
  }, [])

  useEffect(() => {
    fetchAppointments()
  }, [filterDate, filterStatus, filterBarber])

  // Real-time automatic sync on changes from other devices / online bookings
  useEffect(() => {
    const handleRealtimeChange = () => {
      fetchAppointments()
    }
    window.addEventListener('ajjem:appointment-change', handleRealtimeChange)
    return () => {
      window.removeEventListener('ajjem:appointment-change', handleRealtimeChange)
    }
  }, [filterDate, filterStatus, filterBarber, user])

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    try {
      await apiClient.patch(`/appointments/${id}/status`, { status: newStatus })
      toast.success(tx("تم تحديث حالة الموعد بنجاح"))
      fetchAppointments()
    } catch (err: any) {
      toast.error(err.message || tx("فشل تحديث الحالة"))
    }
  }

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formCustomerName || !formCustomerPhone) {
      toast.error(tx("اسم الزبون ورقم هاتفه مطلوبان"))
      return
    }

    try {
      setSaving(true)
      await apiClient.post('/appointments', {
        barber_id: formBarber || null,
        service_id: formService || null,
        appointment_date: formDate,
        appointment_time: formTime,
        customer_name: formCustomerName,
        customer_phone: formCustomerPhone,
        notes: formNotes,
      })
      toast.success(tx("تمت إضافة الموعد بنجاح"))
      setShowAddModal(false)
      fetchAppointments()
      // reset form
      setFormCustomerName('')
      setFormCustomerPhone('')
      setFormNotes('')
    } catch (err: any) {
      toast.error(err.message || tx("فشل إضافة الموعد"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 pb-12" dir={direction}>
      {/* Header */}
      <div data-tour="page-header" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#ffffff] flex items-center gap-2">
            <Calendar className="w-7 h-7 text-amber-500" />
            {user?.role === 'customer' ? t('customerAppointmentsTitle') : t('appointmentsTitle')}
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            {user?.role === 'customer'
              ? t('customerAppointmentsSubtitle')
              : t('appointmentsSubtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {user?.role === 'customer' ? (
            <Link data-tour="appt-add"
              to="/book"
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:from-amber-400 hover:to-orange-400 text-[#ffffff] font-black text-xs rounded-xl shadow-lg transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{t('newBooking')}</span>
            </Link>
          ) : (
            <button data-tour="appt-add"
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-[#ffffff] font-bold text-xs rounded-xl shadow-lg transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>{t('newBooking')}</span>
            </button>
          )}
          <button
            onClick={fetchAppointments}
            className="p-2.5 bg-ink-900 hover:bg-ink-800 border border-ink-800 text-slate-400 hover:text-white rounded-xl transition-all"
            title={t('refresh')}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div data-tour="appt-filters" className="bg-ink-900 border border-ink-800 p-4 rounded-2xl flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-amber-400" />
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-1.5 text-[#ffffff] text-xs focus:outline-none focus:border-amber-500"
          />
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-1.5 text-[#ffffff] text-xs focus:outline-none focus:border-amber-500"
        >
          <option value="">{t('allStatuses')}</option>
          <option value="confirmed">{t('confirmed')}</option>
          <option value="completed">{t('completed')}</option>
          <option value="cancelled">{t('cancelled')}</option>
        </select>

        {user?.role !== 'barber' && (
          <select
            value={filterBarber}
            onChange={(e) => setFilterBarber(e.target.value)}
            className="bg-ink-950 border border-ink-600 rounded-xl px-3 py-1.5 text-[#ffffff] text-xs focus:outline-none focus:border-amber-500"
          >
            <option value="">{t('allBarbers')}</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {getLocalizedName(b, locale)}
              </option>
            ))}
          </select>
        )}

        {filterDate && (
          <button
            onClick={() => setFilterDate('')}
            className="text-slate-400 hover:text-white text-xs underline ms-auto"
          >
            {t('viewAllDates')}
          </button>
        )}
      </div>

      {/* Appointments List */}
      <div data-tour="appt-list" className="bg-ink-900 border border-ink-800 rounded-3xl overflow-hidden shadow-xl">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-400">
            <div className="w-8 h-8 border-2 border-amber-500/20 border-t-amber-500 rounded-full animate-spin mb-3" />
            <span className="text-xs">{t('loading')}</span>
          </div>
        ) : appointments.length === 0 ? (
          <div className="text-center py-16 px-4">
            <Calendar className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-white font-bold text-base mb-1">{t('noAppointmentsTitle')}</h3>
            <p className="text-slate-500 text-xs">{t('noAppointmentsSubtitle')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-ink-950 text-slate-400 border-b border-ink-800">
                <tr>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('time')}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('customerName')}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('phoneNumber')}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('selectBarber')}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('selectService')}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('price')}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t('status')}</th>
                  <th className="py-3.5 px-4 font-semibold text-center">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {appointments.map((apt) => {
                  const statusColors: any = {
                    confirmed: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
                    completed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
                    cancelled: 'bg-red-500/10 text-red-400 border-red-500/20',
                  }

                  return (
                    <tr key={apt.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 text-start">
                        <div className="font-bold text-[#ffffff] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          <span>{apt.appointment_time}</span>
                        </div>
                        <span className="text-[11px] text-slate-500">{apt.appointment_date}</span>
                      </td>

                      <td className="py-3.5 px-4 text-start">
                        <span className="font-semibold text-white">{apt.customer_name}</span>
                        {apt.notes && (
                          <p className="text-[11px] text-slate-500 truncate max-w-xs">{apt.notes}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-300 text-start" dir="ltr">
                        {apt.customer_phone}
                      </td>

                      <td className="py-3.5 px-4 text-slate-300 text-start">
                        {getLocalizedName(apt.barbers, locale) || t('allBarbers')}
                      </td>

                      <td className="py-3.5 px-4 text-slate-300 text-start">
                        {getLocalizedName(apt.services, locale) || t('salonServices')}
                      </td>

                      <td className="py-3.5 px-4 font-bold text-amber-400 text-start">
                        {formatCurrency(Number(apt.total_price || 0))}
                      </td>

                      <td className="py-3.5 px-4 text-start">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                            statusColors[apt.status] || 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {t(apt.status, apt.status)}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {apt.status === 'confirmed' && (
                            <>
                              {user?.role !== 'customer' && (
                                <button
                                  onClick={() => handleUpdateStatus(apt.id, 'completed')}
                                  className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-colors"
                                  title={t('markCompleted')}
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => handleUpdateStatus(apt.id, 'cancelled')}
                                className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                                title={t('cancelAppointment')}
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Modal: Add New Appointment ──────────────────────────────────────── */}
      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={t('newBooking')}
      >
        <form onSubmit={handleCreateAppointment} className="space-y-4 text-xs" dir={direction}>
          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{t('customerName')} *</label>
            <input
              type="text"
              required
              value={formCustomerName}
              onChange={(e) => setFormCustomerName(e.target.value)}
              placeholder={t('customerName')}
              className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{t('customerPhone')} *</label>
            <input
              type="tel"
              required
              value={formCustomerPhone}
              onChange={(e) => setFormCustomerPhone(e.target.value)}
              placeholder="+216 98 123 456"
              className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
              dir="ltr"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">{t('selectBarber')}</label>
              <select
                value={formBarber}
                onChange={(e) => setFormBarber(e.target.value)}
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
              >
                <option value="">{t('allBarbers')}</option>
                {barbers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {getLocalizedName(b, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">{t('selectService')}</label>
              <select
                value={formService}
                onChange={(e) => setFormService(e.target.value)}
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
              >
                <option value="">{t('selectService')}</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getLocalizedName(s, locale)} ({formatCurrency(Number(s.price))})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">{t('appointmentDate')} *</label>
              <input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">{t('appointmentTime')} *</label>
              <input
                type="time"
                required
                value={formTime}
                onChange={(e) => setFormTime(e.target.value)}
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{t('notes')}</label>
            <input
              type="text"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder={t('notes')}
              className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 bg-ink-800 hover:bg-slate-700 text-slate-300 rounded-xl"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl shadow-md transition-all disabled:opacity-50"
            >
              {saving ? t('loading') : t('confirm')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
export default Appointments
