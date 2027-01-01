# efmesh/AGENTS.md: the EF Mesh flasher (fork of meshtastic/web-flasher, branch `ef27`)

For people and AI agents. Upstream's own files (`.github/copilot-instructions.md`, its workflows and templates)
stay as upstream wrote them. This file covers only what EF Mesh adds. EF Mesh contributing rules:
`CONTRIBUTING.md` in the `efmesh/.github` repo; overview of all repos: `docs/HANDOVER.md` in efmesh-deploy.

## What the EF flasher is

A browser flasher served at efmesh.com/flash for the EF firmware build: a device allowlist of 17 boards
(`utils/ef27/allowlist.ts`), a frozen firmware choice from `ef27-manifest.json` (the EF build preselected, the
official unmodified build offered), ESP32 install in the browser (esptool-js), guided UF2 drag steps for
nRF52, then "Next: name your radio and set it up" to `/setup`. Every file is sha256-checked in the browser before it is
written (`utils/ef27/verify.ts`); the manifest is pinned by hash at build time. EF code lives in `app.vue`,
`components/ef27/`, `utils/ef27/` and `scripts/ef27-*.mjs`.

## How it fits

Binaries come from efmesh-firmware (`efmesh/dist/<version>-ef27-<sha>`); efmesh-site's `make site` runs
`nuxt generate` with base `/flash/` and serves the files under `/flash/ef27/` (placeholders from `ef27-local/`
unless `FIRMWARE_DIR` is set). After flashing, people continue on efmesh-setup's `/setup` page.

## Commands (Node 24.x)

```bash
npm install
EF_DIST=../efmesh-firmware/efmesh/dist/2.8.4-ef27-<sha> npm run ef27:fixtures   # manifest + fixtures from a firmware dist
npm run ef27:test      # verified 2026-12-30: 19 passed
npm run ef27:build     # nuxt generate, EF_BASE_URL=http://localhost:4327/flash/ef27; verified 2026-12-30
npm run ef27:e2e       # headless checks + screenshots in docs/screenshots/, Web Serial stubbed; verified 2027-01-01: 44 passed
```

`npm run test:run` (all of upstream's suites) has upstream store suites that fail for a missing optional
dependency, before and after the EF changes; `ef27:test` is the EF gate. Flashing a real board is not tested
here and needs a person at the USB port.

## Rules that must not break

- Never write a file whose sha256 doesn't match the manifest; never fetch from any origin but `EF_BASE_URL`
  (enforced by the CSP). No analytics, remote fonts, PWA or upstream API proxy (all removed on purpose).
- The manifest's `source` for every build names the exact firmware commit, never a branch (a test enforces
  it): GPL corresponding source.
- Only allowlisted boards; only the factory and littlefs images are written to ESP32, after a full erase that
  warns about the squad and identity; nRF52 `.hex` and update images are listed, never written.
- `ef27-local/` holds **placeholder files, not firmware**: never ship it as a release.
- Keep EF changes in EF files where possible, so upstream merges stay small. Upstream fixes go upstream.

## Where to start reading

1. `README.md` (what changed, local prototype, release checklist).
2. `app.vue`, `components/ef27/`, `utils/ef27/manifest.ts`, `utils/ef27/verify.ts`, `utils/ef27/allowlist.ts`.
3. `scripts/ef27-fixtures.mjs`, `scripts/ef27-e2e.mjs`, `ef27-manifest.json`.
