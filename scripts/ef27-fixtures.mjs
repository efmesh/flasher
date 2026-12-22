#!/usr/bin/env node
// Writes ef27-manifest.json and the firmware files it points to (ef27-local/, git-ignored).
// The EF build comes from a real firmware dist directory (efmesh-firmware/efmesh/dist/2.8.4-ef27-<sha>,
// see efmesh/BUILD.md there): real file names, sizes and sha256. The "official" build stays
// deterministic PLACEHOLDER filler until the upstream release files are mirrored at freeze (May 15).
//
//   node scripts/ef27-fixtures.mjs --ef-dist <dir>   regenerate manifest + files
//   node scripts/ef27-fixtures.mjs --check           only verify existing files against the manifest
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'ef27-local')
const manifestPath = join(root, 'ef27-manifest.json')

// Keep in step with utils/ef27/allowlist.ts (allowlist order).
const ESP32 = ['heltec-v3', 'heltec-v4', 'tbeam', 'tbeam-s3-core', 'station-g2', 'heltec-wireless-tracker', 't-deck', 'station-g3']
const NRF52 = ['rak4631', 'rak_wismesh_pocket', 'rak_wismeshtag', 't-echo', 'tracker-t1000-e', 'heltec-mesh-node-t114', 'seeed_xiao_nrf52840_kit', 'seeed_mesh_tracker_X1', 'rak3401-1watt']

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

// --ef-dist: the real EF build. Its commit names the version label and the GPL source link.
const distArg = process.argv[process.argv.indexOf('--ef-dist') + 1]
if (!process.argv.includes('--ef-dist') || !distArg || !existsSync(distArg)) {
  console.error('usage: node scripts/ef27-fixtures.mjs --ef-dist <efmesh-firmware/efmesh/dist/2.8.4-ef27-SHA>')
  process.exit(2)
}
const distDir = resolve(distArg)
const efSha = /-ef27-([0-9a-f]{7,40})$/.exec(basename(distDir))?.[1]
if (!efSha) throw new Error(`dist directory name must end in -ef27-<sha>: ${distDir}`)
const efFileVer = `2.8.4.${efSha}` // the firmware's own version string in its file names
const ef = BUILDS.find(b => b.id === 'ef27')
ef.version = `2.8.4.ef27-${efSha}`
ef.source = `https://github.com/efmesh/firmware/tree/${efSha}`

const manifest = {
  schema: 'efmesh-flasher/ef27/v1',
  frozen: `EF build: real binaries from firmware commit ${efSha} (local test build: MQTT password is the test value, NOT for release). Official build: placeholder files until freeze (May 15). Version label, source link and binaries must name the same commit.`,
  builds: [],
}

function efFile(role, name, extra = {}) {
  const src = join(distDir, name)
  if (!existsSync(src)) return null
  const data = readFileSync(src)
  mkdirSync(join(outDir, 'ef27'), { recursive: true })
  copyFileSync(src, join(outDir, 'ef27', name))
  return { role, path: `ef27/${name}`, sha256: sha(data), size: data.length, ...extra }
}

function spiffsOffset(t) {
  const mt = join(distDir, `firmware-${t}-${efFileVer}.mt.json`)
  if (!existsSync(mt)) return undefined
  const part = JSON.parse(readFileSync(mt, 'utf8')).part?.find(p => p.name === 'spiffs')
  return part ? parseInt(part.offset, 16) : undefined
}

const missing = []
for (const b of BUILDS) {
  const targets = {}
  for (const t of [...ESP32, ...NRF52]) {
    const esp = ESP32.includes(t)
    if (b.id === 'ef27') {
      let files
      if (esp) {
        const fsOff = spiffsOffset(t)
        files = [
          efFile('factory', `firmware-${t}-${efFileVer}.factory.bin`, { offset: 0 }),
          fsOff === undefined ? null : efFile('littlefs', `littlefs-${t}-${efFileVer}.bin`, { offset: fsOff }),
          efFile('update', `firmware-${t}-${efFileVer}.bin`),
        ]
      }
      else {
        files = [efFile('uf2', `firmware-${t}-${efFileVer}.uf2`), efFile('hex', `firmware-${t}-${efFileVer}.hex`)]
      }
      if (!files[0]) { missing.push(t); continue }
      targets[t] = files.filter(Boolean)
      continue
    }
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
if (missing.length) {
  console.error(`EF build missing for: ${missing.join(', ')} (remove them from the allowlist or build them)`)
  process.exit(1)
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(`wrote ${manifestPath}: EF ${efSha} real files + official placeholders in ef27-local/`)
