import fs from 'node:fs'

import posthog from '@posthog/rollup-plugin'
import react from '@vitejs/plugin-react-swc'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const pkg = JSON.parse(
  fs.readFileSync(new URL('./package.json', import.meta.url), 'utf-8'),
)

export const getPosthogSourcemapConfig = ({ command, env = {} }) => {
  if (command !== 'build') return null

  const uploadFlag =
    env.POSTHOG_UPLOAD_SOURCEMAPS ??
    process.env.POSTHOG_UPLOAD_SOURCEMAPS ??
    'false'

  if (String(uploadFlag).toLowerCase() !== 'true') return null

  const personalApiKey = env.POSTHOG_API_KEY || process.env.POSTHOG_API_KEY
  const projectId = env.POSTHOG_PROJECT_ID || process.env.POSTHOG_PROJECT_ID
  const host = env.POSTHOG_HOST || process.env.POSTHOG_HOST

  if (!personalApiKey || !projectId || !host) return null

  return { personalApiKey, projectId, host }
}

export const shouldUploadPosthogSourcemaps = options =>
  Boolean(getPosthogSourcemapConfig(options))

// https://vitejs.dev/config/
export default ({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const posthogSourcemapConfig = getPosthogSourcemapConfig({
    command,
    env: { ...process.env, ...env },
  })

  return defineConfig({
    // Self-hosted builds use relative asset URLs so the backend can serve the app when under a prefix (e.g. Home Assistant ingress).
    // index.html has <base href="/"> which the backend updates when there is a prefix so relative URLs resolve properly.
    base: mode === 'selfhosted' ? './' : '/',
    define: {
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
    },
    // Strip console.* / debugger from production bundles only, so dev logging
    // is untouched. `command` is 'build' for `vite build`, 'serve' for the dev server.
    esbuild: {
      drop: command === 'build' ? ['console', 'debugger'] : [],
    },
    build: {
      rollupOptions: {
        output: {
          // One chunk per language instead of one per JSON file. English is
          // imported eagerly and stays in the main bundle.
          manualChunks: id => {
            const language = id.match(/\/i18n\/locales\/([^/]+)\//)?.[1]
            return language && language !== 'en'
              ? `locale-${language}`
              : undefined
          },
        },
      },
    },
    plugins: [
      react(),
      ...(posthogSourcemapConfig
        ? [
            posthog({
              ...posthogSourcemapConfig,
              sourcemaps: {
                deleteAfterUpload: true,
              },
            }),
          ]
        : []),
      VitePWA({
        includeAssets: [
          'favicon.ico',
          'robots.txt',
          'apple-touch-icon.png',
          'safari-pinned-tab.svg',
          'mstile-150x150.png',
        ],
        injectManifest: {
          globIgnores: ['index.html'],
          globPatterns: ['**/*.{js,css,html,png,svg}'],
        },
        manifest: {
          background_color: '#ffffff',
          display: 'standalone',
          icons: [
            {
              sizes: '192x192',
              src: '/android-chrome-192x192.png',
              type: 'image/png',
            },
            {
              sizes: '512x512',
              src: '/android-chrome-512x512.png',
              type: 'image/png',
            },
            {
              sizes: '64x64',
              src: 'pwa-64x64.png',
              type: 'image/png',
            },
            {
              sizes: '192x192',
              src: 'pwa-192x192.png',
              type: 'image/png',
            },
            {
              sizes: '512x512',
              src: 'pwa-512x512.png',
              type: 'image/png',
            },
            {
              purpose: 'maskable',
              sizes: '512x512',
              src: 'maskable-icon-512x512.png',
              type: 'image/png',
            },
          ],
          name: 'Donetick: Simplify Tasks & Chores, Together.',
          short_name: 'Donetick',
          theme_color: '#ffffff',
        },
        registerType: 'prompt',
        workbox: {
          // The PWA plugin runs after PostHog's upload/cleanup stage, so prevent
          // it from leaving separate service-worker source maps in dist.
          sourcemap: false,
          // Cache only the languages someone uses, not all of them up front.
          globIgnores: ['**/node_modules/**/*', '**/locale-*.js'],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/locale-[^/]+\.js$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'locales',
                expiration: { maxEntries: 6 },
              },
            },
          ],
          maximumFileSizeToCacheInBytes: 6000000, // 6MB
          //Exclude API and Swagger routes from service worker navigation fallback
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//, // Exclude all API routes
            /^\/swagger/, // Exclude all Swagger routes
          ],
          // Do not use skipWaiting/clientsClaim with the prompt flow. The new
          // worker activates only after the user accepts the in-app update.
          skipWaiting: false,
        },
      }),
    ],

    // Dev only: forward /api to the backend so the browser only ever talks to
    // the vite port (same origin, no CORS, one firewall rule per dev server).
    // Use with VITE_APP_API_URL= (empty) and set BACKEND_URL per worktree in
    // .env.development.local, e.g. BACKEND_URL=http://localhost:2022
    server: {
      proxy: {
        '/api': {
          target: env.BACKEND_URL || 'http://localhost:2021',
          changeOrigin: false,
        },
      },
    },

    resolve: {
      alias: [
        {
          find: '@',
          replacement: '/src',
        },
      ],
    },
  })
}
