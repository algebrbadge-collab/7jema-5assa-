import { Badge } from '../../components/ui/Badge'
import { tx } from '../../i18n'

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '—'
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return tx('{0} ث', s)
  const m = Math.floor(s / 60)
  if (m < 60) return tx('{0} د {1} ث', m, s % 60)
  const h = Math.floor(m / 60)
  if (h < 24) return tx('{0} س {1} د', h, m % 60)
  const d = Math.floor(h / 24)
  return tx('{0} ي {1} س', d, h % 24)
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return String(iso)
  }
}

export function RoleBadge({ role }: { role: string }) {
  switch (role) {
    case 'admin':
      return <Badge variant="amber">{tx('مدير عام')}</Badge>
    case 'owner':
      return <Badge variant="purple">{tx('صاحب صالون')}</Badge>
    case 'barber':
      return <Badge variant="blue">{tx('حلاق')}</Badge>
    case 'customer':
      return <Badge variant="success">{tx('زبون')}</Badge>
    default:
      return <Badge variant="gray">{role}</Badge>
  }
}

export function SessionStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'ONLINE':
      return (
        <Badge variant="success" className="gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          {tx('متصل الآن')}
        </Badge>
      )
    case 'ACTIVE':
      return <Badge variant="info">{tx('جلسة نشطة')}</Badge>
    case 'EXITED':
      return <Badge variant="gray">{tx('خرج بنجاح')}</Badge>
    case 'KICKED':
      return <Badge variant="warning">{tx('تم طرده')}</Badge>
    case 'BANNED':
      return <Badge variant="danger">{tx('محظور')}</Badge>
    case 'EXPIRED':
      return <Badge variant="neutral">{tx('منتهية')}</Badge>
    default:
      return <Badge variant="gray">{status}</Badge>
  }
}

export function AccountStatusBadge({ user }: { user: { is_banned?: boolean; is_online?: boolean; is_verified?: boolean } }) {
  if (user.is_banned) {
    return <Badge variant="danger">{tx('محظور')}</Badge>
  }
  if (user.is_online) {
    return (
      <Badge variant="success" className="gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        {tx('متصل الآن')}
      </Badge>
    )
  }
  if (user.is_verified === false) {
    return <Badge variant="warning">{tx('غير مفعّل')}</Badge>
  }
  return <Badge variant="info">{tx('نشط')}</Badge>
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val)
    return `"${str.replace(/"/g, '""')}"`
  }
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
