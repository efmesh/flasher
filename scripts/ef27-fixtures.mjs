#!/usr/bin/env node
// Writes ef27-manifest.json and the PLACEHOLDER firmware files it points to (ef27-local/,
// git-ignored). The files are deterministic filler bytes, not firmware: they exist so the
// flasher's sha256 gate can be exercised locally. Real builds replace them at freeze (May 15).
//
//   node scripts/ef27-fixtures.mjs          regenerate manifest + files
//   node scripts/ef27-fixtures.mjs --check  only verify existing files against the manifest
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'ef27-local')
const manifestPath = join(root, 'ef27-manifest.json')

const ESP32 = ['heltec-v3', 'heltec-v4', 'tbeam', 'tbeam-s3-core', 'station-g2']
const NRF52 = ['rak4631', 'rak_wismesh_pocket', 'rak_wismeshtag', 't-echo', 'tracker-t1000-e']

const BUILDS = [
  {
    id: 'ef27',
    kind: 'ef',
    default: true,
    title: 'EF Mesh firmware (M-Powered)',
    version: '2.8.4.ef27-cf1f92e',
    summary: 'EF settings built in (MediumFast, US, EF channels, event mode) plus the EF position patch: your squad gets your exact position, and forest-chat gets an approximate one (about 90 m) that anyone at EF can see. Turn forest-chat position off to stop that.',
    // GPL: the source link must name the exact commit each binary was built from (the one in the
    // version label), never a moving branch.
    source: 'https://github.com/efmesh/firmware/tree/cf1f92e',
  },
  {
    id: 'official',
    kind: 'official',
    default: false,
    title: 'Official firmware (unmodified)',
    version: '2.8.4.7e9e4b7',
    summary: 'The unmodified upstream release, same version. No EF settings or patch: run /setup afterwards to apply the EF settings.',
    source: 'https://github.com/meshtastic/firmware/tree/7e9e4b7',
  },
]

function filler(seed, size) {
  const out = Buffer.alloc(size)
  let block = createHash('sha256').update(seed).digest()
  for (let off = 0; off < size; off += 32) {
    block.copy(out, off)
    block = createHash('sha256').update(block).digest()
  }
  return out
}

const sha = b => createHash('sha256').update(b).digest('hex')

if (process.argv.includes('--check')) {
  const m = JSON.parse(readFileSync(manifestPath, 'utf8'))
  let bad = 0
  for (const b of m.builds) for (const files of Object.values(b.targets)) for (const f of files) {
    const got = sha(readFileSync(join(outDir, f.path)))
    if (got !== f.sha256) { bad++; console.error(`MISMATCH ${f.path}`) }
  }
  console.log(bad ? `${bad} mismatches` : 'all files match the manifest')
  process.exit(bad ? 1 : 0)
}

const manifest = {
  schema: 'efmesh-flasher/ef27/v1',
  frozen: 'PROTOTYPE 2026-12-22: placeholder files, not firmware. Real builds and hashes land at the May 15 freeze, all from ONE firmware commit: version label, source link and binaries must name the same commit.',
  builds: [],
}
for (const b of BUILDS) {
  const targets = {}
  for (const t of [...ESP32, ...NRF52]) {
    const esp = ESP32.includes(t)
    const name = esp ? `firmware-${t}-${b.version}.factory.bin` : `firmware-${t}-${b.version}.uf2`
    const path = `${b.id}/${name}`
    const data = filler(`${b.id}/${t}`, esp ? 16384 : 12288)
    mkdirSync(join(outDir, b.id), { recursive: true })
    writeFileSync(join(outDir, path), data)
    targets[t] = [esp
      ? { role: 'factory', path, sha256: sha(data), size: data.length, offset: 0 }
      : { role: 'uf2', path, sha256: sha(data), size: data.length }]
  }
  manifest.builds.push({ ...b, targets })
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(`wrote ${manifestPath} and ${Object.keys(manifest.builds[0].targets).length * BUILDS.length} placeholder files in ef27-local/`)
