# AJJEM Frontend

The AJJEM dashboard and public booking experience are built with React, TypeScript, Vite, Tailwind CSS, and TanStack Query.

## Development

```bash
npm install
npm run dev
```

By default, the frontend sends API requests to `http://localhost:3001/api`. Set `VITE_API_URL` at build time to use another API base URL.

## Production build

```bash
npm run build
npm run preview
```

The current interface is Arabic-first (RTL). Salon and service names support Arabic and English; currency and accounting precision are currently configured for TND with three decimal places.
