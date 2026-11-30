import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Canonical public URL baked into production builds for shareable links.
// On Vercel it defaults to the project's production domain.
const LOCAL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i

function resolvePublicAppUrl(isProd: boolean): string {
  const candidates = [
    process.env.VITE_PUBLIC_APP_URL,
    process.env.PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ]
  for (const raw of candidates) {
    const trimmed = String(raw || '').trim().replace(/\/+$/, '')
    if (!trimmed) continue
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    if (isProd && LOCAL_RE.test(normalized)) continue
    return normalized
  }
  return ''
}

export default defineConfig(({ command }) => {
  const isProd = command === 'build' || process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
  const PUBLIC_APP_URL = resolvePublicAppUrl(isProd)

  return {
  plugins: [react()],
  define: {
    'import.meta.env.VITE_PUBLIC_APP_URL': JSON.stringify(PUBLIC_APP_URL),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  }
})
