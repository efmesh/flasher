#!/usr/bin/env node
// Headless check of the generated EF flasher against the local server. No hardware:
// navigator.serial is replaced by a stub that records calls and always refuses.
//   npm run ef27:build && npm run ef27:e2e
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PW = process.env.PLAYWRIGHT_PATH || `${process.env.HOME}/code/beta-sonoran-all/node_modules/playwright/index.js`
const pw = await import(PW)
const { chromium } = pw.chromium ? pw : pw.default
const root = fileURLToPath(new URL('..', import.meta.url))
const shots = join(root, 'docs/screenshots')
mkdirSync(shots, { recursive: true })
const ORIGIN = 'http://localhost:4327'
const manifest = JSON.parse(readFileSync(join(root, 'ef27-manifest.json'), 'utf8'))
const ALLOW = ['heltec-v3', 'heltec-v4', 'tbeam', 'tbeam-s3-core', 'station-g2', 'rak4631', 'rak_wismesh_pocket', 'rak_wismeshtag', 't-echo', 'tracker-t1000-e', 'heltec-wireless-tracker', 't-deck', 'heltec-mesh-node-t114', 'seeed_xiao_nrf52840_kit', 'seeed_mesh_tracker_X1', 'rak3401-1watt', 'station-g3']

const server = spawn(process.execPath, [join(root, 'scripts/ef27-serve.mjs')], { stdio: ['ignore', 'pipe', 'ignore'] })
await new Promise(r => server.stdout.once('data', r))
process.on('exit', () => server.kill())
process.on('uncaughtException', (e) => { console.error(e); process.exit(2) })
process.on('unhandledRejection', (e) => { console.error(e); process.exit(2) })

let failures = 0
const results = []
function check(name, ok, extra = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`)
  if (!ok) failures++
}

const SERIAL_STUB = () => {
  window.__serialCalls = 0
  Object.defineProperty(navigator, 'serial', {
    configurable: true,
    value: {
      requestPort: async () => { window.__serialCalls++; throw new DOMException('No port selected by the user.', 'NotFoundError') },
      getPorts: async () => [],
      addEventListener() {}, removeEventListener() {},
    },
  })
}

{
  // The meta CSP can't carry frame-ancestors; the server must (the real host too: README "Deploy headers").
  const r = await fetch(`${ORIGIN}/`)
  check('no framing: frame-ancestors none + X-Frame-Options DENY', r.headers.get('content-security-policy') === "frame-ancestors 'none'" && r.headers.get('x-frame-options') === 'DENY')
}

const browser = await chromium.launch()
async function newPage(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: opts.dpr || 1, isMobile: !!opts.mobile, hasTouch: !!opts.mobile, acceptDownloads: true, ...(opts.userAgent ? { userAgent: opts.userAgent } : {}) })
  await ctx.addInitScript(SERIAL_STUB)
  const page = await ctx.newPage()
  page.errors = []
  page.foreign = []
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()) })
  page.on('pageerror', e => page.errors.push(String(e)))
  page.on('request', (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) page.foreign.push(r.url()) })
  await page.goto(`${ORIGIN}/${opts.query || ''}`)
  await page.waitForSelector('[data-testid=device-option]')
  // Every device picture loaded (a full-page screenshot must not catch blank cards).
  await page.waitForFunction(() => [...document.querySelectorAll('.ef-device img')].every(i => i.complete && i.naturalWidth > 0))
  return page
}
const fileFor = (build, target) => manifest.builds.find(b => b.id === build).targets[target].find(f => f.role === 'factory' || f.role === 'uf2')
const tamper = (path) => { const b = readFileSync(join(root, 'ef27-local', path)); b[100] ^= 0xFF; return b }
const serialCalls = page => page.evaluate(() => window.__serialCalls)

// ---------- desktop ----------
{
  const page = await newPage({ width: 1280, height: 900 })
  const targets = await page.$$eval('[data-testid=device-option]', els => els.map(e => e.dataset.target))
  check(`allowlist only (${ALLOW.length} EF devices, nothing else)`, JSON.stringify(targets) === JSON.stringify(ALLOW), targets.join(','))
  await page.screenshot({ path: join(shots, 'desktop-1-devices.png'), fullPage: true })

  await page.click('[data-target=heltec-v3]')
  await page.waitForSelector('[data-testid=build-option]')
  const builds = await page.$$eval('[data-testid=build-option]', els => els.map(e => ({ id: e.dataset.build, checked: e.querySelector('input').checked })))
  check('EF build listed first and preselected', builds[0]?.id === 'ef27' && builds[0].checked && builds.filter(b => b.checked).length === 1, JSON.stringify(builds))
  check('official unmodified build offered', builds.some(b => b.id === 'official'))
  check('desktop Chrome: no "needs a computer" banner', await page.$('[data-testid=need-computer]') === null)
  check('our three picks are marked', (await page.$$('[data-testid=device-pick]')).length === 3)
  check('ESP32: "before you install" says the squad and identity are wiped', /squad is wiped/.test(await page.textContent('[data-testid=erase-warning]')) && /security identity/.test(await page.textContent('[data-testid=erase-warning]')))
  check('no Meshtastic product name in header', !(await page.textContent('header')).includes('Meshtastic'))
  check('trademark notice present', (await page.textContent('footer')).includes('Meshtastic® is a registered trademark of Meshtastic LLC'))
  check('firmware source link for selected build', (await page.getAttribute('[data-testid=firmware-source]', 'href')) === manifest.builds[0].source)

  // ESP32, matching hash: verified, then (and only then) the serial chooser is asked for.
  await page.click('[data-testid=esp32-install]')
  await page.waitForSelector('[data-testid=no-port]')
  check('ESP32 good hash -> verified then serial chooser requested once', await serialCalls(page) === 1)
  await page.screenshot({ path: join(shots, 'desktop-2-esp32-verified.png'), fullPage: true })

  // Official build switch keeps working.
  await page.click('[data-build=official] input')
  check('can switch to official build', await page.isChecked('[data-build=official] input'))
  check('no console errors (desktop happy path)', page.errors.length === 0, page.errors.join(' | '))
  check('no requests outside our origin', page.foreign.length === 0, page.foreign.join(','))
  await page.context().close()
}
{
  // ESP32 hash mismatch: refused, serial never requested.
  const page = await newPage({ width: 1280, height: 900 })
  const f = fileFor('ef27', 'heltec-v3')
  await page.route(`**/flash/ef27/${f.path}`, r => r.fulfill({ status: 200, body: tamper(f.path), contentType: 'application/octet-stream' }))
  await page.click('[data-target=heltec-v3]')
  await page.click('[data-testid=esp32-install]')
  await page.waitForSelector('[data-testid=integrity-refusal]')
  check('ESP32 hash mismatch -> refusal shown', true)
  check('ESP32 hash mismatch -> serial chooser never requested', await serialCalls(page) === 0)
  check('ESP32 hash mismatch -> no "next" step offered', await page.$('[data-testid=next-setup]') === null)
  await page.screenshot({ path: join(shots, 'desktop-3-esp32-hash-mismatch.png'), fullPage: true })
  check('no console errors (mismatch path)', page.errors.length === 0, page.errors.join(' | '))
  await page.context().close()
}
{
  // ESP32 filesystem image (written after the factory image) is hash-checked too.
  const page = await newPage({ width: 1280, height: 900 })
  const fs = manifest.builds.find(b => b.id === 'ef27').targets['heltec-v3'].find(f => f.role === 'littlefs')
  await page.route(`**/flash/ef27/${fs.path}`, r => r.fulfill({ status: 200, body: tamper(fs.path), contentType: 'application/octet-stream' }))
  await page.click('[data-target=heltec-v3]')
  await page.click('[data-testid=esp32-install]')
  await page.waitForSelector('[data-testid=integrity-refusal]')
  check('ESP32 littlefs mismatch -> refusal, serial chooser never requested', await serialCalls(page) === 0)
  await page.context().close()
}
{
  // nRF52 guided UF2: verified download, then Next -> /setup.
  const page = await newPage({ width: 1280, height: 900 })
  await page.click('[data-target=t-echo]')
  await page.waitForSelector('[data-testid=uf2-download]')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=uf2-download]')])
  const f = fileFor('ef27', 't-echo')
  const bytes = readFileSync(await dl.path())
  check('nRF52 download is the EF build with the manifest hash', dl.suggestedFilename() === f.path.split('/').pop() && createHash('sha256').update(bytes).digest('hex') === f.sha256, dl.suggestedFilename())
  check('nRF52 never touches Web Serial', await serialCalls(page) === 0)
  check('nRF52 Done stays disabled until "used before?" is answered', await page.isDisabled('[data-testid=uf2-done]'))
  await page.click('[data-testid=uf2-reuse-used]')
  await page.click('[data-testid=uf2-done]')
  const kept = await page.textContent('[data-testid=next-kept-settings]')
  check('nRF52 used before -> required warning: old settings kept, fix red items or factory reset', /Required/.test(kept) && /factory reset/.test(kept) && /chgme-squad/.test(kept))
  await page.screenshot({ path: join(shots, 'desktop-4b-nrf52-used-before.png'), fullPage: true })
  await page.click('[data-testid=uf2-reuse-new]')
  await page.click('[data-testid=uf2-done]')
  check('nRF52 new node -> no kept-settings warning', await page.$('[data-testid=next-kept-settings]') === null)
  const href = await page.getAttribute('[data-testid=next-setup]', 'href')
  check('"Next: name your radio and set it up" links to /setup', href === '/setup' && (await page.textContent('[data-testid=next-setup]')).trim() === 'Next: name your radio and set it up')
  const nextText = (await page.textContent('[data-testid=next-text]')).replace(/\s+/g, ' ')
  check('finish screen says to name the radio, on efmesh.com/setup or in the EF Mesh app', /give your radio a name/.test(nextText) && nextText.includes('efmesh.com/setup') && nextText.includes('EF Mesh app'), nextText)
  await page.screenshot({ path: join(shots, 'desktop-4-nrf52-guide-next.png'), fullPage: true })
  check('no console errors (nRF52 path)', page.errors.length === 0, page.errors.join(' | '))
  check('no requests outside our origin (nRF52 path)', page.foreign.length === 0, page.foreign.join(','))
  await page.click('[data-testid=next-setup]')
  await page.waitForURL(`${ORIGIN}/setup`)
  // efmesh-setup's wizard (12-22) retitled its page "EF Mesh: start here"; older builds say "EF Mesh setup".
  check('Next lands on the local setup tool', /^EF Mesh(: start here| setup)/.test(await page.title()), await page.title())
  await page.context().close()
}
{
  // nRF52 hash mismatch: refused, nothing saved.
  const page = await newPage({ width: 1280, height: 900 })
  const f = fileFor('ef27', 'tracker-t1000-e')
  await page.route(`**/flash/ef27/${f.path}`, r => r.fulfill({ status: 200, body: tamper(f.path) }))
  let downloaded = false
  page.on('download', () => { downloaded = true })
  await page.click('[data-target=tracker-t1000-e]')
  await page.click('[data-testid=uf2-download]')
  await page.waitForSelector('[data-testid=integrity-refusal]')
  await page.waitForTimeout(300)
  check('nRF52 hash mismatch -> refusal, no download, Done stays disabled', !downloaded && await page.isDisabled('[data-testid=uf2-done]'))
  await page.context().close()
}
{
  // Tampered manifest: nothing offered.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  await page.route('**/flash/ef27/ef27-manifest.json', async (r) => {
    const body = readFileSync(join(root, 'ef27-manifest.json'), 'utf8').replace('2.8.4.ef27', '2.8.5.ef27')
    await r.fulfill({ status: 200, body, contentType: 'application/json' })
  })
  await page.goto(`${ORIGIN}/`)
  await page.click('[data-target=heltec-v3]')
  await page.waitForSelector('[data-testid=manifest-error]')
  check('tampered manifest -> refused, no builds offered', (await page.$$('[data-testid=build-option]')).length === 0)
  await ctx.close()
}

{
  // A link from the /setup wizard preselects the device it names; anything outside the EF list is ignored.
  const page = await newPage({ width: 1280, height: 900 }, { query: '?device=seeed_mesh_tracker_X1' })
  await page.waitForSelector('[data-testid=uf2-download]')
  const picked = await page.$$eval('[data-testid=device-option][aria-checked=true]', els => els.map(e => e.dataset.target))
  check('?device=<EF env> preselects that device and opens its install guide', JSON.stringify(picked) === '["seeed_mesh_tracker_X1"]', picked.join(','))
  check('?device= guide names the X1 drive', (await page.textContent('[data-testid=uf2-drive-name]')).includes('X1'))
  await page.context().close()
  for (const q of ['?device=tlora-v2-1-1_6', '?device=heltec-v3-tft', '?device=%3Cscript%3E']) {
    const p2 = await newPage({ width: 1280, height: 900 }, { query: q })
    const none = await p2.$$eval('[data-testid=device-option][aria-checked=true]', els => els.length)
    check(`${q} (not on the EF list) is ignored: nothing preselected`, none === 0 && await p2.$('[data-testid=step-firmware]') === null)
    check(`no console errors (${q})`, p2.errors.length === 0, p2.errors.join(' | '))
    await p2.context().close()
  }
}

// ---------- mobile ----------
{
  const page = await newPage({ width: 390, height: 844 }, { dpr: 2, mobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
  await page.waitForSelector('[data-testid=need-computer]')
  check('phone: banner on load says flashing needs a computer with Chrome or Edge and a USB cable', /needs a computer/.test(await page.textContent('[data-testid=need-computer]')) && /Chrome or Edge/.test(await page.textContent('[data-testid=need-computer]')) && /USB/.test(await page.textContent('[data-testid=need-computer]')))
  check('phone: no card says "Installs in this browser"', !(await page.textContent('.ef-devices')).includes('in this browser'))
  check('phone: every device picture loaded', await page.evaluate(() => [...document.querySelectorAll('.ef-device img')].every(i => i.naturalWidth > 0)))
  await page.screenshot({ path: join(shots, 'mobile-1-devices.png'), fullPage: true })
  await page.click('[data-target=rak4631]')
  await page.waitForSelector('[data-testid=uf2-download]')
  await page.screenshot({ path: join(shots, 'mobile-2-nrf52-guide.png'), fullPage: true })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  check('mobile: no horizontal overflow', !overflow)
  check('no console errors (mobile)', page.errors.length === 0, page.errors.join(' | '))
  await page.context().close()
}

await browser.close()
server.kill()
console.log(results.join('\n'))
console.log(failures ? `\n${failures} FAILED` : `\nall ${results.length} checks passed`)
process.exit(failures ? 1 : 0)
