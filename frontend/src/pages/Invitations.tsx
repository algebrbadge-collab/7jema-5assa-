import React, { useState, useEffect } from 'react'
import {
  UserPlus, Copy, Check, Trash2, RefreshCw, QrCode
} from 'lucide-react'
import toast from 'react-hot-toast'
import { apiClient } from '../api/client'
import { Modal } from '../components/ui/Modal'

import { tx, getI18nLocale } from '../i18n'
import { inviteLink } from '../lib/publicUrl'
import { InviteQrModal, type InviteForQr } from '../components/ui/InviteQrModal'
export function Invitations() {
  const [invitations, setInvitations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // New Invite Modal
  const [showModal, setShowModal] = useState(false)
  const [creating, setCreating] = useState(false)
  const [barberName, setBarberName] = useState('')
  const [barberEmail, setBarberEmail] = useState('')
  const [barberPhone, setBarberPhone] = useState('')
  const [commissionRate, setCommissionRate] = useState('50')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [qrInvite, setQrInvite] = useState<InviteForQr | null>(null)

  const fetchInvitations = async () => {
    try {
      setLoading(true)
      const res = await apiClient.get('/invitations')
      setInvitations(res.data || [])
    } catch (err: any) {
      toast.error(err.message || tx("فشل تحميل قائمة الدعوات"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInvitations()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!barberName.trim()) {
      toast.error(tx("اسم الحلاق مطلوب"))
      return
    }

    try {
      setCreating(true)
      const res = await apiClient.post('/invitations', {
        barber_name: barberName.trim(),
        email: barberEmail.trim() || null,
        phone: barberPhone.trim() || null,
        commission_rate: Number(commissionRate) || 50,
      })

      toast.success(tx("تم إنشاء رابط الدعوة بنجاح! انسخ الرابط وأرسله للحلاق."))
      setShowModal(false)
      setBarberName('')
      setBarberEmail('')
      setBarberPhone('')
      setCommissionRate('50')
      fetchInvitations()
      // Show the QR straight away so the barber can scan it from this screen
      if (res.data?.token) setQrInvite(res.data)
    } catch (err: any) {
      toast.error(err.message || tx("فشل إنشاء الدعوة"))
    } finally {
      setCreating(false)
    }
  }

  const handleCopy = (url: string, id: string) => {
    navigator.clipboard.writeText(url)
    setCopiedId(id)
    toast.success(tx("تم نسخ رابط الدعوة إلى الحافظة"))
    setTimeout(() => setCopiedId(null), 2500)
  }

  const handleRevoke = async (id: string) => {
    if (!window.confirm(tx("هل أنت متأكد من إلغاء هذا الرابط؟ لن يتمكن الحلاق من استخدامه بعد الآن."))) return
    try {
      await apiClient.delete(`/invitations/${id}`)
      toast.success(tx("تم إلغاء الدعوة بنجاح"))
      fetchInvitations()
    } catch (err: any) {
      toast.error(err.message || tx("فشل إلغاء الدعوة"))
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div data-tour="page-header" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#ffffff] flex items-center gap-2">
            <UserPlus className="w-7 h-7 text-amber-500" />
            {tx("دعوات الحلاقين وروابط الانضمام")}
          </h1>
          <p className="text-slate-400 text-xs mt-1">
            {tx("أرسل دعوات مشفّرة ومحمية لضم حلاقين جدد لصالونك مع تحديد عمولتهم مسبقاً.")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button data-tour="invite-create"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-[#ffffff] font-bold text-xs rounded-xl shadow-lg transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>{tx("دعوة حلاق جديد")}</span>
          </button>
          <button
            onClick={fetchInvitations}
            className="p-2.5 bg-ink-900 hover:bg-ink-800 border border-ink-800 text-slate-400 hover:text-white rounded-xl transition-all"
            title={tx("تحديث")}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Invitations Table */}
      <div data-tour="invite-table" className="bg-ink-900 border border-ink-800 rounded-3xl overflow-hidden shadow-xl">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-400">
            <div className="w-8 h-8 border-2 border-amber-500/20 border-t-amber-500 rounded-full animate-spin mb-3" />
            <span className="text-xs">{tx("جاري تحميل الدعوات...")}</span>
          </div>
        ) : invitations.length === 0 ? (
          <div className="text-center py-16 px-4">
            <UserPlus className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-white font-bold text-base mb-1">{tx("لا توجد دعوات حالية")}</h3>
            <p className="text-slate-500 text-xs max-w-sm mx-auto mb-4">
              {tx("يمكنك دعوة الحلاقين عبر إرسال رابط مشفر خاص بكل حلاق ينضم به فوراً لصالونك.")}
            </p>
            <button
              onClick={() => setShowModal(true)}
              className="px-4 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-xl text-xs font-bold transition-all"
            >
              {tx("إنشاء أول دعوة")}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-ink-950 text-slate-400 border-b border-ink-800">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">{tx("الحلاق")}</th>
                  <th className="py-3.5 px-4 font-semibold">{tx("البريد / الهاتف")}</th>
                  <th className="py-3.5 px-4 font-semibold">{tx("نسبة العمولة")}</th>
                  <th className="py-3.5 px-4 font-semibold">{tx("الحالة")}</th>
                  <th className="py-3.5 px-4 font-semibold">{tx("تاريخ الانتهاء")}</th>
                  <th className="py-3.5 px-4 font-semibold text-center">{tx("رابط الدعوة")}</th>
                  <th className="py-3.5 px-4 font-semibold text-center">{tx("إجراءات")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800">
                {invitations.map((inv) => {
                  const statusBadge: any = {
                    pending: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
                    accepted: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
                    revoked: 'bg-red-500/10 text-red-400 border-red-500/20',
                    expired: 'bg-slate-800 text-slate-400 border-slate-700',
                  }
                  const statusLabel: any = {
                    pending: tx("في الانتظار"),
                    accepted: tx("تم القبول"),
                    revoked: tx("ملغاة"),
                    expired: tx("منتهية"),
                  }

                  const isPending = inv.status === 'pending' && !inv.is_expired

                  return (
                    <tr key={inv.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 px-4 font-bold text-white">
                        {inv.barber_name}
                      </td>

                      <td className="py-3.5 px-4 text-slate-300">
                        {inv.email || inv.phone || <span className="text-slate-500">{tx("غير محدد")}</span>}
                      </td>

                      <td className="py-3.5 px-4 font-bold text-amber-400">
                        {inv.commission_rate}%
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                            statusBadge[inv.status] || 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {statusLabel[inv.status] || inv.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-slate-400">
                        {new Date(inv.expires_at).toLocaleDateString(getI18nLocale())}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {isPending ? (
                          <div className="inline-flex items-center gap-1.5">
                          <button data-tour="invite-qr"
                            type="button"
                            onClick={() => setQrInvite(inv)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ink-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs transition-all border border-ink-600"
                            title={tx('رمز QR لدعوة الحلاق')}
                          >
                            <QrCode className="w-3.5 h-3.5 text-amber-400" />
                            <span>QR</span>
                          </button>
                          <button
                            onClick={() => handleCopy(inviteLink(inv.token, inv.invite_url), inv.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-ink-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs transition-all border border-ink-600"
                          >
                            {copiedId === inv.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span className="text-emerald-400 font-bold">{tx("تم النسخ")}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-amber-400" />
                                <span>{tx("نسخ الرابط")}</span>
                              </>
                            )}
                          </button>
                          </div>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {isPending && (
                          <button
                            onClick={() => handleRevoke(inv.id)}
                            className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                            title={tx("إلغاء الدعوة")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Modal: Invitation QR code ───────────────────────────────────────── */}
      <InviteQrModal invite={qrInvite} onClose={() => setQrInvite(null)} />

      {/* ── Modal: Create Invitation ────────────────────────────────────────── */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={tx("إنشاء دعوة حلاق جديد")}
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{tx("اسم الحلاق الكامل *")}</label>
            <input
              type="text"
              required
              value={barberName}
              onChange={(e) => setBarberName(e.target.value)}
              placeholder={tx("مثال: حسام التونسي")}
              className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1 font-semibold">{tx("البريد الإلكتروني (اختياري)")}</label>
              <input
                type="email"
                value={barberEmail}
                onChange={(e) => setBarberEmail(e.target.value)}
                placeholder="barber@gmail.com"
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1 font-semibold">{tx("رقم الهاتف (اختياري)")}</label>
              <input
                type="tel"
                value={barberPhone}
                onChange={(e) => setBarberPhone(e.target.value)}
                placeholder="+216 98 000 000"
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-semibold">{tx("نسبة عمولة الحلاق المبدئية (%) *")}</label>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="100"
                required
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                placeholder="50"
                className="w-full px-3 py-2 bg-ink-950 border border-ink-600 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500"
              />
              <span className="absolute end-3 top-2 text-slate-400">%</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">{tx("يمكنك تعديل هذه النسبة لاحقاً لكل حلاق في أي وقت.")}</p>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 py-2 bg-ink-800 hover:bg-slate-700 text-slate-300 rounded-xl"
            >
              {tx("إلغاء")}
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-[#ffffff] font-bold rounded-xl shadow-md transition-all disabled:opacity-50"
            >
              {creating ? tx("جاري الإنشاء...") : tx("توليد رابط الدعوة")}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
export default Invitations
