/**
 * Canonical public URL of the web app, used for every link the API hands out
 * (barber invitations, booking links, emails…).
 *
 * Resolution order:
 *   1. PUBLIC_APP_URL                       explicit setting (recommended)
 *   2. first entry of FRONTEND_URL          (also used as the CORS allowlist)
 *   3. VERCEL_PROJECT_PRODUCTION_URL        stable production domain on Vercel
 *   4. the request's own host               (behind a trusted proxy)
 *   5. http://localhost:5173                development only — never in production
 */
const LOCAL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

function clean(url) {
  if (!url) return null;
  let value = String(url).trim().replace(/\/+$/, '');
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  return value;
}

export function publicAppUrl(req) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL) || Boolean(process.env.VERCEL_ENV);

  const candidates = [
    process.env.PUBLIC_APP_URL,
    ...String(process.env.FRONTEND_URL || '').split(','),
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ].map(clean).filter(Boolean);

  for (const url of candidates) {
    // A leftover localhost value must never leak into production links
    if (isProd && LOCAL_RE.test(url)) continue;
    return url;
  }

  if (req) {
    const host = req.get?.('x-forwarded-host') || req.get?.('host');
    const proto = (req.get?.('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    if (host && !(isProd && /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(host))) {
      return `${proto}://${host}`;
    }
  }

  return isProd ? '' : 'http://localhost:5173';
}

/** Absolute link to a path of the web app, e.g. appLink(req, `/invite/${token}`). */
export function appLink(req, pathname) {
  const base = publicAppUrl(req);
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${base}${path}`;
}
