# EF Mesh Flasher, M-Powered (branch `ef27`)

**Modified version.** This branch is a modified copy of the Meshtastic Web Flasher
(meshtastic/web-flasher, GPL-3.0), changed by the EF Mesh project starting 2026-12-22.
It is distributed under the same GNU GPL v3.0 (see `LICENSE`). Upstream history is kept.
People and AI agents new to it: start with `efmesh/AGENTS.md` (what EF adds, commands, rules).

What changed (all in this branch):
- New EF flow in `app.vue` + `components/ef27/`: device allowlist (`utils/ef27/allowlist.ts`),
  frozen firmware choice from `ef27-manifest.json` (EF build preselected, official unmodified build offered),
  ESP32 install in the browser (esptool-js), guided UF2 drag for nRF52, then "Next: name your radio and set it up" -> `/setup`.
- ESP32: the factory image (offset 0) and the littlefs image (spiffs offset from the build's mt.json) are
  written after a full erase, like upstream's clean install; the app-only `update` image and nRF52 `.hex`
  are listed with hashes but never written by the browser.
- Every file is sha256-checked in the browser before anything is flashed or saved (`utils/ef27/verify.ts`);
  the manifest itself is pinned by hash at build time.
- Removed: analytics/RUM/cookie plugins, remote fonts, PWA, i18n, the api.meshtastic.org proxy.
  The only runtime origin is `EF_BASE_URL` (placeholder `https://ef-origin-placeholder.invalid/...`), enforced by a CSP.

Local prototype:
```bash
npm install
EF_DIST=../efmesh-firmware/efmesh/dist/2.8.4-ef27-<sha> npm run ef27:fixtures
                        # EF build = real binaries from the firmware dist (efmesh/BUILD.md there);
                        # official build = placeholder filler until the freeze
npm run ef27:test       # unit tests
npm run ef27:build      # nuxt generate with EF_BASE_URL=http://localhost:4327/flash/ef27
npm run ef27:e2e        # headless checks + screenshots in docs/screenshots/ (no hardware: Web Serial is stubbed)
```

Release checklist (review 2026-12-22 L6):
- **Source for every binary (GPL).** Each build's `source` in the manifest points at the exact firmware
  commit in its version label (a test checks this), never a branch. At the freeze, build all EF binaries
  from ONE commit and regenerate version, source and hashes together. The EF binary embeds the shared
  `efgw` MQTT login, so the published corresponding source must include it too (it can be read out of the
  binary anyway).
- **Deploy headers.** The meta CSP can't carry `frame-ancestors`, so the host must send
  `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY` (the local server does).
- Open: `script-src 'unsafe-inline'` stays while Nuxt inlines its bootstrap; replacing it needs a hash
  computed after `nuxt generate`. Unused upstream dependencies (`@meshtastic/core`,
  `@meshtastic/transport-web-serial`, `@nuxtjs/i18n`, xterm) are still in `package.json`; removing them
  needs a lockfile refresh with network access.

Meshtastic® is a registered trademark of Meshtastic LLC. EF Mesh is a community project and is not
affiliated with or endorsed by the Meshtastic project.

---

## Upstream README

[![Vercel](https://img.shields.io/static/v1?label=Powered%20by&message=Vercel&style=flat&logo=vercel&color=000000)](https://vercel.com?utm_source=meshtastic&utm_campaign=oss)
[![CLA assistant](https://cla-assistant.io/readme/badge/meshtastic/web-flasher)](https://cla-assistant.io/meshtastic/web-flasher)

# Meshtastic Web Flasher

## Introduction
Welcome to the Meshtastic Web Flasher - a user-friendly, robust tool designed for flashing Meshtastic devices. Leveraging the power of Nuxt/Vue and Tailwind CSS, this web application offers an easy-to-use interface for device flashing.

## Key Features
- **Espressif's esptool.js Integration**: Incorporates the official JavaScript port of Espressif's esptool for enhanced robustness and compatibility with newer Espressif silicon.
- **All-in-One Platform Support**: Designed to be a comprehensive solution, supporting a wide range of devices including nRF52 and Pico UF2.
- **Developer-Friendly Design**: Built with Nuxt/Vue, simplifying the development and maintenance process.
- **Built-in Serial Monitor**: The built-in Serial Monitor allows debugging and troubleshooting of issues encountered on Meshtastic devices via the native serial logging interface.

## Getting Started
To use the Meshtastic Web Flasher, simply visit [https://flasher.meshtastic.org](https://flasher.meshtastic.org). The website is designed to be intuitive and easy to navigate, allowing you to start flashing your devices right away.

## Contributing
Interested in contributing? Here's how you can get involved:

1. Clone this repository.
2. Make sure to install the dependencies:
```bash
pnpm install
```
3. Start the development server on `http://localhost:3000`:
```bash
pnpm run dev
```

Check out the full Nuxt [deployment documentation](https://nuxt.com/docs/getting-started/deployment#presets) for more information.

## Feedback and Support
For bug reports, feature requests, or general queries, please open an issue in this repository. Your feedback helps us improve and evolve the Meshtastic Web Flasher.

Thank you for using and supporting the Meshtastic Web Flasher.

## Stats

![Alt](https://repobeats.axiom.co/api/embed/b5590d57a9c3443c86121c36ded22aeb28f709d2.svg "Repobeats analytics image")
