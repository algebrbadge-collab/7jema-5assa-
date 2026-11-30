import { useEffect, useState } from 'react'
import { WifiOff, Wifi } from 'lucide-react'

import { tx } from '../../i18n'
/**
 * Slim banner shown while the browser is offline, plus a short "back online"
 * confirmation. Data refetches automatically on reconnect (React Query +
 * realtime resync), so the user only needs to know the state.
 */
export function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [justRecovered, setJustRecovered] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const goOnline = () => {
      setOnline(true)
      setJustRecovered(true)
      timer = setTimeout(() => setJustRecovered(false), 2500)
    }
    const goOffline = () => {
      setOnline(false)
      setJustRecovered(false)
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      if (timer) clearTimeout(timer)
    }
  }, [])

  if (online && !justRecovered) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-3 inset-x-0 z-[80] mx-auto w-fit flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold shadow-2xl border backdrop-blur-xl animate-fade-in ${
        online
          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
          : 'bg-slate-900/90 border-white/10 text-slate-200'
      }`}
    >
      {online ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4 text-amber-300" />}
      {online ? tx("عاد الاتصال — تمت مزامنة البيانات") : tx("أنت غير متصل بالإنترنت — ستتم المزامنة تلقائياً عند عودة الاتصال")}
    </div>
  )
}
