/**
 * Canonical public URL of the app for every link we generate or share
 * (booking links, QR codes, WhatsApp messages, invitations).
 *
 * Production builds use VITE_PUBLIC_APP_URL, which vite.config.ts fills from
 * Vercel's production domain when not set explicitly, so links are correct
 * even when generated from a preview deployment. During local development the
 * current origin is used so links can be tested locally.
 */
const LOCAL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i
const RAW_BUILD_URL = (import.meta.env.VITE_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '')
const BUILD_URL = (!import.meta.env.DEV && LOCAL_RE.test(RAW_BUILD_URL)) ? '' : RAW_BUILD_URL

export function publicAppUrl(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  if (import.meta.env.DEV) return origin
  return BUILD_URL || origin
}

export function appLink(pathname: string): string {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`
  return `${publicAppUrl()}${path}`
}

/** Booking link for a shop (by slug), optionally pre-selecting a barber. */
export function bookingLink(slug?: string | null, barberId?: string | null): string {
  const url = appLink(slug ? `/book/${encodeURIComponent(slug)}` : '/book')
  return barberId ? `${url}?barber=${encodeURIComponent(barberId)}` : url
}

/** Barber invitation link, ensuring production builds never emit a localhost or relative URL. */
export function inviteLink(token: string, backendUrl?: string | null): string {
  const trimmed = (backendUrl || '').trim()
  if (trimmed && /^https?:\/\//i.test(trimmed) && (import.meta.env.DEV || !LOCAL_RE.test(trimmed))) {
    return trimmed
  }
  return appLink(`/invite/${encodeURIComponent(token)}`)
}
