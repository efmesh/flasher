// Build-time constants for the EF Mesh Flasher (ef27). Inlined by vite.define in nuxt.config.ts.

/** Our own origin + path that serves ef27-manifest.json and the firmware files. The only runtime origin. */
export const EF_BASE_URL: string = process.env.EF_BASE_URL || 'https://ef-origin-placeholder.invalid/flash/ef27'

/** Where "Next: set up for EF" goes (the efmesh-setup Web Serial checker + QR builder). */
export const EF_SETUP_URL: string = process.env.EF_SETUP_URL || '/setup'

/** sha256 of ef27-manifest.json at build time; the served manifest must match it byte for byte. */
export const EF_MANIFEST_SHA256: string = process.env.EF_MANIFEST_SHA256 || ''

export const EF_MANIFEST_URL = `${EF_BASE_URL}/ef27-manifest.json`

/** GPL-3.0 corresponding-source locations (placeholders until the efmesh GitHub org repos exist). */
export const EF_FLASHER_SOURCE_URL = 'https://github.com/efmesh/flasher'
export const UPSTREAM_FLASHER_URL = 'https://github.com/meshtastic/web-flasher'
