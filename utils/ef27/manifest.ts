// The frozen EF firmware manifest (ef27-manifest.json). The app offers exactly the
// builds it lists, preselects the one marked default (the EF build), and refuses
// any file whose sha256 differs from it.
import { EF_BASE_URL, EF_MANIFEST_SHA256, EF_MANIFEST_URL } from './config'
import { IntegrityError, verifySha256 } from './verify'

export interface Ef27File {
  /** esp32: 'factory' (written at offset with a full erase); nrf52: 'uf2' (drag-and-drop). */
  role: 'factory' | 'uf2'
  path: string // relative to EF_BASE_URL
  sha256: string
  size: number
  offset?: number // esp32 only
}

export interface Ef27Build {
  id: string
  kind: 'ef' | 'official'
  default: boolean
  title: string
  version: string
  summary: string
  source: string // GPL-3.0 corresponding source for this exact build
  targets: Record<string, Ef27File[]>
}

export interface Ef27Manifest {
  schema: 'efmesh-flasher/ef27/v1'
  frozen: string
  builds: Ef27Build[]
}

/** Resolves a manifest path against EF_BASE_URL and refuses anything that would leave our origin. */
export function resolveFileUrl(path: string, base: string = EF_BASE_URL): string {
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(path) || path.includes('..')) {
    throw new Error(`Manifest path ${path} must be relative to the EF origin`)
  }
  const url = new URL(path, `${base}/`)
  if (url.origin !== new URL(base).origin) throw new Error(`Manifest path ${path} leaves the EF origin`)
  return url.href
}

export function validateManifest(m: unknown): Ef27Manifest {
  const man = m as Ef27Manifest
  if (!man || man.schema !== 'efmesh-flasher/ef27/v1' || !Array.isArray(man.builds) || man.builds.length === 0) {
    throw new Error('Unrecognised EF manifest')
  }
  if (man.builds.filter(b => b.default).length !== 1) throw new Error('EF manifest must mark exactly one default build')
  for (const b of man.builds) {
    for (const [target, files] of Object.entries(b.targets)) {
      if (!files.length) throw new Error(`${b.id}/${target}: no files`)
      for (const f of files) {
        if (!/^[0-9a-f]{64}$/.test(f.sha256)) throw new Error(`${b.id}/${target}: bad sha256`)
        resolveFileUrl(f.path)
      }
    }
  }
  return man
}

/** The default (EF) build first, then the rest in manifest order. */
export function orderedBuilds(m: Ef27Manifest): Ef27Build[] {
  return [...m.builds].sort((a, b) => Number(b.default) - Number(a.default))
}

export async function loadManifest(
  fetchImpl: typeof fetch = fetch,
  url: string = EF_MANIFEST_URL,
  pinnedSha256: string = EF_MANIFEST_SHA256,
): Promise<Ef27Manifest> {
  const res = await fetchImpl(url, { cache: 'no-store', credentials: 'omit' })
  if (!res.ok) throw new Error(`Could not load the EF firmware list (HTTP ${res.status}).`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (!pinnedSha256) throw new IntegrityError('This build has no pinned manifest hash.', '', '')
  await verifySha256(bytes, pinnedSha256, 'EF firmware list')
  return validateManifest(JSON.parse(new TextDecoder().decode(bytes)))
}

/** Downloads one firmware file and verifies it. Throws IntegrityError on any mismatch. */
export async function fetchVerifiedFile(file: Ef27File, fetchImpl: typeof fetch = fetch): Promise<Uint8Array> {
  const url = resolveFileUrl(file.path)
  const res = await fetchImpl(url, { cache: 'no-store', credentials: 'omit' })
  if (!res.ok) throw new Error(`Could not download ${file.path} (HTTP ${res.status}).`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  await verifySha256(bytes, file.sha256, file.path.split('/').pop() || file.path, file.size)
  return bytes
}
