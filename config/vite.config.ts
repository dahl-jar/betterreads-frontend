import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { ProxyOptions, ViteDevServer } from 'vite'
import { defineConfig } from 'vitest/config'

const DEV_API_TARGET = process.env.VITE_DEV_API_TARGET ?? 'https://api.betterreadsapp.com'

const DEV_AUTH_TARGET = process.env.VITE_DEV_AUTH_TARGET ?? DEV_API_TARGET
const SESSION_PREFIX = '/__session'
const SESSION_ROUTES = new Set([
  'POST /api/v1/auth/login',
  'POST /api/v1/auth/refresh',
  'POST /api/v1/auth/logout',
  'POST /api/v1/auth/register',
  'POST /api/v1/auth/verify-email',
  'POST /api/v1/auth/forgot-password',
  'POST /api/v1/auth/reset-password',
  'GET /api/v1/auth/profile',
  'PUT /api/v1/auth/password',
  'DELETE /api/v1/auth/profile',
])

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36'

function devApiProxy(target = DEV_API_TARGET): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    secure: true,
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.setHeader('user-agent', BROWSER_USER_AGENT)
      })
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'session-proxy',
      configureServer(server: ViteDevServer): void {
        server.middlewares.use((request, _response, next) => {
          const path = request.url?.split('?')[0]
          if (SESSION_ROUTES.has(`${request.method} ${path}`)) {
            request.url = SESSION_PREFIX + request.url
          }
          next()
        })
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) =>
          /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)
            ? 'react'
            : undefined,
      },
    },
  },
  server: {
    proxy: {
      [SESSION_PREFIX]: {
        ...devApiProxy(DEV_AUTH_TARGET),
        rewrite: (path: string): string => path.slice(SESSION_PREFIX.length),
      },
      '/api': devApiProxy(),
      '/healthz': devApiProxy(),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/testing/setup.ts'],
    css: true,
    env: {
      VITE_API_BASE_URL: 'http://localhost:8080',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/testing/**', 'src/main.tsx'],
    },
  },
})
