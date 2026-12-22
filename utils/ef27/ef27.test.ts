import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import hardwareList from '../../public/data/hardware-list.json'
import { EF_ALLOWLIST, EF_DEVICES, buildEfDevices } from './allowlist'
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
