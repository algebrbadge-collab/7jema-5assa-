import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { Copy, Download, MessageCircle } from 'lucide-react'
import { Modal } from './Modal'
import { tx } from '../../i18n'
import { inviteLink } from '../../lib/publicUrl'

export interface InviteForQr {
  token: string
  barber_name: string
  invite_url?: string | null
  commission_rate?: number | string
}

/**
 * Scannable QR code for a barber invitation. The barber scans it with the
 * phone camera and lands directly on the production invite page.
 */
export function InviteQrModal({ invite, onClose }: { invite: InviteForQr | null; onClose: () => void }) {
  const [qr, setQr] = useState('')
  const url = invite ? inviteLink(invite.token, invite.invite_url) : ''

  useEffect(() => {
    if (!url) { setQr(''); return }
    let alive = true
    QRCode.toDataURL(url, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#141412', light: '#ffffff' }, // dark modules on white: scannable everywhere
    })
      .then((data) => { if (alive) setQr(data) })
      .catch(() => toast.error(tx('تعذر توليد رمز QR')))
    return () => { alive = false }
  }, [url])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(tx('تم نسخ رابط الدعوة إلى الحافظة'))
    } catch {
      toast.error(tx('تعذر النسخ، انسخ الرابط يدوياً'))
    }
  }

  const download = () => {
    if (!qr || !invite) return
    const a = document.createElement('a')
    a.href = qr
    a.download = `invite-${invite.barber_name.replace(/\s+/g, '-')}.png`
    a.click()
  }

  const whatsapp = invite
    ? `https://wa.me/?text=${encodeURIComponent(tx('مرحباً {0}، هذا رابط انضمامك إلى فريق الصالون: {1}', invite.barber_name, url))}`
    : '#'

  return (
    <Modal
      isOpen={!!invite}
      onClose={onClose}
      title={tx('رمز QR لدعوة الحلاق')}
      description={invite ? tx('اطلب من {0} مسح الرمز بكاميرا الهاتف لفتح صفحة الانضمام مباشرة.', invite.barber_name) : undefined}
      size="sm"
    >
      <div className="space-y-4">
        <div className="mx-auto w-64 h-64 rounded-xl border border-ink-600 bg-[#ffffff] p-2 flex items-center justify-center">
          {qr ? (
            <img src={qr} alt={tx('رمز QR لدعوة الحلاق')} className="w-full h-full" />
          ) : (
            <div className="skeleton w-full h-full" />
          )}
        </div>

        <p className="num text-[11px] text-slate-400 break-all text-center select-all" dir="ltr">{url}</p>

        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={copy} className="btn-secondary text-xs px-2">
            <Copy className="w-4 h-4" />
            {tx('نسخ الرابط')}
          </button>
          <button type="button" onClick={download} disabled={!qr} className="btn-secondary text-xs px-2">
            <Download className="w-4 h-4" />
            {tx('تحميل PNG')}
          </button>
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs px-2">
            <MessageCircle className="w-4 h-4" />
            {tx('واتساب')}
          </a>
        </div>
      </div>
    </Modal>
  )
}
