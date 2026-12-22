#!/usr/bin/env node
// Local-only test server (127.0.0.1). Serves:
//   /                     the generated flasher (.output/public, from `npm run ef27:build`)
//   /flash/ef27/ef27-manifest.json   the committed manifest
//   /flash/ef27/<build>/<file>       placeholder files from ef27-local/ (scripts/ef27-fixtures.mjs)
//   /setup                ~/code/efmesh-setup/web (read-only), standing in for efmesh.com/setup
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const PORT = Number(process.env.PORT || 4327)
const mounts = [
  ['/flash/ef27/ef27-manifest.json', join(root, 'ef27-manifest.json')],
  ['/flash/ef27/', join(root, 'ef27-local')],
  ['/setup', join(homedir(), 'code/efmesh-setup/web')],
  ['/', join(root, '.output/public')],
]
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain' }

function resolvePath(url) {
  const path = decodeURIComponent(new URL(url, 'http://x').pathname)
  for (const [prefix, dir] of mounts) {
    if (path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`)) {
      if (!dir.endsWith('/') && !prefix.endsWith('/') && existsSync(dir) && statSync(dir).isFile()) return dir
      const rel = normalize(path.slice(prefix.length)).replace(/^([/\\])+/, '')
      let file = join(dir, rel)
      if (!file.startsWith(dir)) return null
      if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
      return existsSync(file) ? file : null
    }
  }
  return null
}

createServer((req, res) => {
  const file = resolvePath(req.url)
  if (!file) { res.writeHead(404).end('not found'); return }
  // frame-ancestors only works as a header (the meta CSP can't carry it): no framing, so the flasher can't be
  // overlaid by another site. The real host must send the same two headers (README "Deploy headers").
  res.writeHead(200, {
    'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store',
    'content-security-policy': "frame-ancestors 'none'", 'x-frame-options': 'DENY',
  })
  createReadStream(file).pipe(res)
}).listen(PORT, '127.0.0.1', () => console.log(`EF flasher on http://localhost:${PORT}/`))
