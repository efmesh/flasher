// Build-time constants for the EF Mesh Flasher (ef27). Inlined by vite.define in nuxt.config.ts.

/**
 * Our own origin + path that serves ef27-manifest.json and the firmware files. The only runtime origin.
 * A root-relative value (e.g. '/flash/ef27', the efmesh.com site build) means "this page's own origin":
 * it is resolved here at runtime, and the build's CSP then allows connect-src 'self' only.
 */
const EF_BASE_URL_RAW: string = process.env.EF_BASE_URL || 'https://ef-origin-placeholder.invalid/flash/ef27'
export const EF_BASE_URL: string = EF_BASE_URL_RAW.startsWith('/') && !EF_BASE_URL_RAW.startsWith('//')
  ? new URL(EF_BASE_URL_RAW, globalThis.location?.origin ?? 'http://localhost').href.replace(/\/+$/, '')
  : EF_BASE_URL_RAW

/** The app's public base path (Nuxt app.baseURL, '/flash/' on efmesh.com). Always ends in '/'. */
export const EF_PUBLIC_BASE: string = process.env.EF_PUBLIC_BASE || '/'

/** A file from public/ (e.g. 'img/ef27/favicon.svg') under the app's base path. */
export const pub = (path: string): string => `${EF_PUBLIC_BASE}${path.replace(/^\/+/, '')}`

/** Where "Next: name your radio and set it up" goes (the efmesh-setup Web Serial checker + QR builder). */
export const EF_SETUP_URL: string = process.env.EF_SETUP_URL || '/setup'

/** sha256 of ef27-manifest.json at build time; the served manifest must match it byte for byte. */
export const EF_MANIFEST_SHA256: string = process.env.EF_MANIFEST_SHA256 || ''

export const EF_MANIFEST_URL = `${EF_BASE_URL}/ef27-manifest.json`

/** GPL-3.0 corresponding-source locations (placeholders until the efmesh GitHub org repos exist). */
export const EF_FLASHER_SOURCE_URL = 'https://github.com/efmesh/flasher'
export const UPSTREAM_FLASHER_URL = 'https://github.com/meshtastic/web-flasher'
