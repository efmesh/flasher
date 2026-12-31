import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import hardwareList from '../../public/data/hardware-list.json'
import { EF_ALLOWLIST, EF_DEVICES, buildEfDevices, efDeviceFromQuery } from './allowlist'
import { EF_PICKS, flashSupport } from './env'
import { fetchVerifiedFile, loadManifest, orderedBuilds, resolveFileUrl, validateManifest, type Ef27File } from './manifest'
import { IntegrityError, sha256Hex, verifySha256 } from './verify'

const manifestBytes = readFileSync(new URL('../../ef27-manifest.json', import.meta.url))
const manifestJson = JSON.parse(manifestBytes.toString('utf8'))
const hex = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
const fakeFetch = (body: Uint8Array, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch

describe('allowlist', () => {
  it('every allowlisted target exists upstream with a known architecture', () => {
    expect(EF_DEVICES.map(d => d.target)).toEqual(EF_ALLOWLIST.map(e => e.target))
    for (const d of EF_DEVICES) expect(['esp32', 'nrf52']).toContain(d.arch)
  })
  it('covers the EF list: Heltec V3/V4, T-Beam, RAK4631/WisMesh, T-Echo, Station G2, T1000-E', () => {
    const t = EF_DEVICES.map(d => d.target)
    for (const want of ['heltec-v3', 'heltec-v4', 'tbeam', 'rak4631', 't-echo', 'station-g2', 'tracker-t1000-e']) expect(t).toContain(want)
    expect(t.some(x => x.startsWith('rak_wismesh'))).toBe(true)
  })
  it('nRF52 boards have UF2 steps and ESP32 boards do not', () => {
    for (const d of EF_DEVICES) expect(Boolean(d.uf2)).toBe(d.arch === 'nrf52')
  })
  it('UF2 drive names are the bootloaders\' volume labels, not the firmware USB names', () => {
    // Sources: UF2 drive-name research (vendor docs + nRF52_Bootloader board.h), 2026-12-22.
    const want: Record<string, string[]> = {
      'rak4631': ['RAK4631'],
      'rak_wismesh_pocket': ['RAK4631'],
      'rak_wismeshtag': ['RAK4631'],
      't-echo': ['TECHOBOOT', 'T-Echo'],
      'tracker-t1000-e': ['T1000-E'],
      'heltec-mesh-node-t114': ['HT-n5262'],
      'seeed_xiao_nrf52840_kit': ['XIAO-SENSE', 'XIAO-BOOT'],
      'seeed_mesh_tracker_X1': ['X1'],
      'rak3401-1watt': ['RAK4631', 'RAK3401'],
    }
    const nrf = EF_DEVICES.filter(d => d.arch === 'nrf52')
    expect(nrf.map(d => d.target).sort()).toEqual(Object.keys(want).sort())
    for (const d of nrf) expect(d.uf2!.driveNames, d.target).toEqual(want[d.target])
    const byTarget = (t: string) => EF_DEVICES.find(d => d.target === t)!.uf2!.enterBootloader
    expect(byTarget('seeed_mesh_tracker_X1')).not.toMatch(/twice/) // no reset button
    expect(byTarget('seeed_mesh_tracker_X1')).toMatch(/white light/)
    expect(byTarget('rak_wismeshtag')).toMatch(/back button on top/)
    expect(byTarget('rak_wismeshtag')).not.toMatch(/reset/)
  })
  it('?device= preselects only allowlisted EF targets', () => {
    for (const d of EF_DEVICES) expect(efDeviceFromQuery(`?device=${encodeURIComponent(d.target)}`)?.target).toBe(d.target)
    expect(efDeviceFromQuery('?device=SEEED_MESH_TRACKER_X1')?.target).toBe('seeed_mesh_tracker_X1')
    expect(efDeviceFromQuery('?device=%20t-echo%20')?.target).toBe('t-echo')
    for (const bad of ['', '?device=', '?device=tlora-v2-1-1_6', '?device=heltec-v3-tft', '?device=../heltec-v3', '?hwModel=43', '?device=<script>'])
      expect(efDeviceFromQuery(bad), bad).toBeNull()
  })
  it('throws on an unknown target', () => {
    expect(() => buildEfDevices((hardwareList as any[]).filter(r => r.platformioTarget !== 'heltec-v3'))).toThrow(/heltec-v3/)
  })
})

describe('manifest', () => {
  it('the committed manifest is valid, EF build is the single default and is ordered first', () => {
    const m = validateManifest(manifestJson)
    expect(orderedBuilds(m)[0].kind).toBe('ef')
    expect(m.builds.some(b => b.kind === 'official')).toBe(true)
  })
  it('each build links its source at the exact commit in its version label, never a branch (GPL)', () => {
    for (const b of manifestJson.builds) {
      const commit = /([0-9a-f]{7,40})$/.exec(b.version)?.[1]
      expect(commit, b.id).toBeTruthy()
      expect(b.source, b.id).toMatch(new RegExp(`/tree/${commit}$`))
    }
  })
  it('lists a file for every allowlisted device in every build', () => {
    for (const b of manifestJson.builds) for (const d of EF_DEVICES) expect(b.targets[d.target]?.length).toBeGreaterThan(0)
  })
  it('ESP32 targets carry one factory image at offset 0, written files have offsets; nRF52 targets one uf2', () => {
    const ef = manifestJson.builds.find((b: any) => b.kind === 'ef')
    for (const d of EF_DEVICES) {
      const files = ef.targets[d.target]
      if (d.arch === 'esp32') {
        expect(files.filter((f: any) => f.role === 'factory').map((f: any) => f.offset), d.target).toEqual([0])
        for (const f of files.filter((f: any) => f.role === 'littlefs')) expect(f.offset, d.target).toBeGreaterThan(0)
      }
      else {
        expect(files.filter((f: any) => f.role === 'uf2').length, d.target).toBe(1)
      }
    }
  })
  it('refuses unknown roles, a written file without offset, and targets without exactly one primary file', () => {
    const base = { schema: 'efmesh-flasher/ef27/v1', frozen: '', builds: [] as any[] }
    const one = (files: any[]) => ({ ...base, builds: [{ id: 'x', kind: 'ef', default: true, title: '', version: '', summary: '', source: '', targets: { t: files } }] })
    const h = 'a'.repeat(64)
    expect(() => validateManifest(one([{ role: 'factory', path: 'a.bin', sha256: h, size: 1, offset: 0 }]))).not.toThrow()
    expect(() => validateManifest(one([{ role: 'factory', path: 'a.bin', sha256: h, size: 1 }]))).toThrow(/offset/)
    expect(() => validateManifest(one([{ role: 'factory', path: 'a.bin', sha256: h, size: 1, offset: 0 }, { role: 'littlefs', path: 'b.bin', sha256: h, size: 1 }]))).toThrow(/offset/)
    expect(() => validateManifest(one([{ role: 'boot', path: 'a.bin', sha256: h, size: 1 }]))).toThrow(/role/)
    expect(() => validateManifest(one([{ role: 'update', path: 'a.bin', sha256: h, size: 1 }]))).toThrow(/exactly one/)
    expect(() => validateManifest(one([{ role: 'uf2', path: 'a.uf2', sha256: h, size: 1 }, { role: 'uf2', path: 'b.uf2', sha256: h, size: 1 }]))).toThrow(/exactly one/)
  })
  it('refuses paths that leave the EF origin', () => {
    const base = 'https://ef.example/flash/ef27'
    expect(resolveFileUrl('ef27/a.bin', base)).toBe('https://ef.example/flash/ef27/ef27/a.bin')
    expect(() => resolveFileUrl('https://evil.example/a.bin', base)).toThrow()
    expect(() => resolveFileUrl('//evil.example/a.bin', base)).toThrow()
    expect(() => resolveFileUrl('../../a.bin', base)).toThrow()
  })
  it('loadManifest accepts the pinned bytes and refuses a changed manifest', async () => {
    const pin = hex(manifestBytes)
    await expect(loadManifest(fakeFetch(manifestBytes), 'x', pin)).resolves.toBeTruthy()
    const tampered = new TextEncoder().encode(manifestBytes.toString('utf8').replace('"default": true', '"default": true '))
    await expect(loadManifest(fakeFetch(tampered), 'x', pin)).rejects.toBeInstanceOf(IntegrityError)
    await expect(loadManifest(fakeFetch(manifestBytes), 'x', '')).rejects.toBeInstanceOf(IntegrityError)
  })
})

describe('sha256 gate', () => {
  const data = new Uint8Array([1, 2, 3, 4])
  it('passes on a match', async () => {
    await expect(verifySha256(data, await sha256Hex(data), 'f', 4)).resolves.toBeUndefined()
  })
  it('refuses on a hash mismatch, a size mismatch or a malformed expected hash', async () => {
    await expect(verifySha256(data, '0'.repeat(64), 'f')).rejects.toBeInstanceOf(IntegrityError)
    await expect(verifySha256(data, await sha256Hex(data), 'f', 5)).rejects.toBeInstanceOf(IntegrityError)
    await expect(verifySha256(data, 'abc', 'f')).rejects.toBeInstanceOf(IntegrityError)
  })
  it('fetchVerifiedFile refuses a tampered download', async () => {
    const file: Ef27File = { role: 'uf2', path: 'ef27/x.uf2', sha256: hex(data), size: 4 }
    await expect(fetchVerifiedFile(file, fakeFetch(data))).resolves.toEqual(data)
    await expect(fetchVerifiedFile(file, fakeFetch(new Uint8Array([1, 2, 3, 5])))).rejects.toBeInstanceOf(IntegrityError)
  })
})

describe('flash support (checked on load)', () => {
  it('a phone is told to use a computer, even if it claims Web Serial', () => {
    expect(flashSupport({ hasSerial: false, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' })).toBe('phone')
    expect(flashSupport({ hasSerial: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile' })).toBe('phone')
  })
  it('a desktop without Web Serial (Firefox, Safari) is told to use Chrome or Edge', () => {
    expect(flashSupport({ hasSerial: false, userAgent: 'Mozilla/5.0 (Macintosh) Firefox/130.0' })).toBe('browser')
    expect(flashSupport({ hasSerial: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0' })).toBe('ok')
  })
  it('the three picks are on the EF list', () => {
    for (const p of EF_PICKS) expect(EF_DEVICES.map(d => d.target)).toContain(p)
  })
})
