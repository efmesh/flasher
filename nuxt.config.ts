// nuxt.config.ts — EF Mesh Flasher (ef27 branch of a GPL-3.0 fork of meshtastic/web-flasher)
//
// Changes from upstream for EF Mesh 2027 (Phase 4 prototype):
//  - no analytics, RUM, cookie banner, remote fonts, PWA or i18n modules;
//  - no api.meshtastic.org proxy: the only runtime origin is EF_BASE_URL;
//  - the ef27 manifest's sha256 is pinned into the build (EF_MANIFEST_SHA256);
//  - a Content-Security-Policy limits connect-src to 'self' + EF_BASE_URL.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineNuxtConfig } from 'nuxt/config'

// Placeholder for our own future origin. `.invalid` can never resolve, so a build
// that forgot to set EF_BASE_URL fails closed instead of fetching from somewhere else.
const EF_BASE_URL_PLACEHOLDER = 'https://ef-origin-placeholder.invalid/flash/ef27'
const efBaseUrl = (process.env.EF_BASE_URL || EF_BASE_URL_PLACEHOLDER).replace(/\/+$/, '')
const efOrigin = new URL(efBaseUrl).origin
const efSetupUrl = process.env.EF_SETUP_URL || '/setup'

// Pin the frozen manifest: the app refuses a served manifest whose bytes differ.
const manifestBytes = readFileSync(new URL('./ef27-manifest.json', import.meta.url))
const efManifestSha256 = createHash('sha256').update(manifestBytes).digest('hex')

const csp = [
  `default-src 'self'`,
  `connect-src 'self' ${efOrigin}`,
  `img-src 'self' data: blob:`,
  `style-src 'self' 'unsafe-inline'`,
  // Nuxt's generated index inlines its config bootstrap.
  `script-src 'self' 'unsafe-inline'`,
  `font-src 'self'`,
  `object-src 'none'`,
  `base-uri 'self'`,
  // frame-ancestors only works as an HTTP header: set it on the host at deploy.
].join('; ')

const ignoredDevWatchPaths = [
  '**/.claude/**',
  '**/.git/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/ef27-local/**',
  '**/test-results/**',
]

export default defineNuxtConfig({
  modules: ['@pinia/nuxt'],
  ssr: false,
  devtools: { enabled: false },

  app: {
    head: {
      title: 'EF Mesh Flasher, M-Powered',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Install EF Mesh firmware on your node for Electric Forest 2027.' },
        { 'http-equiv': 'Content-Security-Policy', 'content': csp },
        { name: 'referrer', content: 'no-referrer' },
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/img/ef27/favicon.svg' }],
    },
  },
  css: ['~/assets/css/ef27.css'],

  ignore: ignoredDevWatchPaths,
  routeRules: { '/': { prerender: true } },
  watchers: { chokidar: { ignored: ignoredDevWatchPaths } },
  compatibilityDate: '2024-09-03',

  vite: {
    define: {
      'process.env.EF_BASE_URL': JSON.stringify(efBaseUrl),
      'process.env.EF_SETUP_URL': JSON.stringify(efSetupUrl),
      'process.env.EF_MANIFEST_SHA256': JSON.stringify(efManifestSha256),
    },
    server: { watch: { ignored: ignoredDevWatchPaths } },
  },
})
