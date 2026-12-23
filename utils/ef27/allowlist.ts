// The EF device allowlist. Only these boards are offered; everything else in the
// upstream hardware list is hidden. Keys are upstream `platformioTarget` values,
// checked against public/data/hardware-list.json (see allowlist.test.ts).
import hardwareList from '../../public/data/hardware-list.json'

export type EfArch = 'esp32' | 'nrf52'

export interface EfDevice {
  target: string // platformioTarget
  name: string // display name shown to people
  upstreamName: string // upstream displayName, for cross-checking
  arch: EfArch
  image: string | null // /img/devices/<file> from upstream artwork
  /**
   * nRF52 only: how to reach the UF2 bootloader and what the drive is called. The bootloader (factory or
   * Meshtastic), not our firmware, names the drive, so one device can show more than one name.
   */
  uf2?: { enterBootloader: string, driveNames: string[] }
}

interface Entry {
  target: string
  name: string
  uf2?: EfDevice['uf2']
}

// Bench-verify every drive name and button sequence before May 15 (PLAN Phase 0 hardware list).
export const EF_ALLOWLIST: Entry[] = [
  { target: 'heltec-v3', name: 'Heltec V3' },
  { target: 'heltec-v4', name: 'Heltec V4' },
  { target: 'tbeam', name: 'LILYGO T-Beam' },
  { target: 'tbeam-s3-core', name: 'LILYGO T-Beam Supreme' },
  { target: 'station-g2', name: 'B&Q Station G2' },
  {
    target: 'rak4631',
    name: 'RAK WisBlock 4631 (WisMesh starter kit)',
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveNames: ['RAK4631'] },
  },
  {
    target: 'rak_wismesh_pocket',
    name: 'RAK WisMesh Pocket',
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveNames: ['RAK4631'] },
  },
  {
    target: 'rak_wismeshtag',
    name: 'RAK WisMesh Tag',
    // No reset button: a double-press of the back button on top enters DFU (RAK WisMesh Tag quick start).
    uf2: { enterBootloader: 'Press the back button on top of the Tag twice quickly.', driveNames: ['RAK4631'] },
  },
  {
    target: 't-echo',
    name: 'LILYGO T-Echo',
    uf2: { enterBootloader: 'Press the reset button (the one next to the USB port) twice quickly.', driveNames: ['TECHOBOOT', 'T-Echo'] }, // T-Echo: older community bootloader
  },
  {
    target: 'tracker-t1000-e',
    name: 'Seeed SenseCAP T1000-E',
    uf2: { enterBootloader: 'Hold the button, plug in the magnetic USB cable, then let go when the light stays on.', driveNames: ['T1000-E'] },
  },
  // Festival-common extras (12-22): only offered because the EF build exists for them.
  { target: 'heltec-wireless-tracker', name: 'Heltec Wireless Tracker (V1.1)' },
  { target: 't-deck', name: 'LILYGO T-Deck' },
  {
    target: 'heltec-mesh-node-t114',
    name: 'Heltec Mesh Node T114',
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveNames: ['HT-n5262'] },
  },
  {
    target: 'seeed_xiao_nrf52840_kit',
    name: 'Seeed XIAO nRF52840 kit',
    uf2: { enterBootloader: 'Press the tiny reset button twice quickly.', driveNames: ['XIAO-SENSE', 'XIAO-BOOT'] }, // depends on the bootloader the kit shipped with
  },
  // Devices the efmesh site recommends (owner 12-22). Drive names come from the bootloaders' UF2_VOLUME_LABEL
  // (X1-BOOT in the X1 board file is the running firmware's USB name, not the drive): bench-verify.
  {
    target: 'seeed_mesh_tracker_X1',
    name: 'Seeed SenseCAP MeshTracker X1',
    // No reset button, so a double-press does nothing.
    uf2: { enterBootloader: 'Unplug it. Hold the button, then plug in the USB cable while still holding it. Let go when the white light stays on (it can take a few tries).', driveNames: ['X1'] },
  },
  {
    // PeakMesh Ultimate / Summit / Altitude / Magnet Mover / Magnet Climber with the "RAK High Power
    // Kit" radio. UNCONFIRMED board: RAK3401 + 1 W booster (the kit the site's DIY fallback names);
    // check on a unit. The "Standard" radio option is probably a RAK4631: pick RAK WisBlock 4631.
    target: 'rak3401-1watt',
    name: 'PeakMesh solar camp node, RAK High Power Kit (RAK3401 1W)',
    uf2: { enterBootloader: 'Open the case and press the reset button on the WisBlock board twice quickly.', driveNames: ['RAK4631', 'RAK3401'] }, // RAK factory bootloader / Meshtastic bootloader
  },
  { target: 'station-g3', name: 'B&Q Station G3' },
]

interface HardwareRow {
  platformioTarget: string
  displayName: string
  architecture: string
  images?: string[]
}

function archOf(upstream: string): EfArch {
  if (upstream.startsWith('esp32')) return 'esp32'
  if (upstream.startsWith('nrf52')) return 'nrf52'
  throw new Error(`EF allowlist: unsupported architecture ${upstream}`)
}

export function buildEfDevices(rows: HardwareRow[] = hardwareList as HardwareRow[]): EfDevice[] {
  return EF_ALLOWLIST.map((entry) => {
    const row = rows.find(r => r.platformioTarget === entry.target)
    if (!row) throw new Error(`EF allowlist: ${entry.target} is not in the upstream hardware list`)
    const arch = archOf(row.architecture)
    if (arch === 'nrf52' && !entry.uf2) throw new Error(`EF allowlist: ${entry.target} needs UF2 steps`)
    return {
      target: entry.target,
      name: entry.name,
      upstreamName: row.displayName,
      arch,
      image: row.images?.[0] ?? null,
      uf2: entry.uf2,
    }
  })
}

export const EF_DEVICES: EfDevice[] = buildEfDevices()

/**
 * The device a link into the flasher names with `?device=<env>` (the /setup wizard sends the PlatformIO env).
 * Only our allowlisted targets are accepted (case-insensitive); anything else is ignored and the person picks.
 */
export function efDeviceFromQuery(search: string, devices: EfDevice[] = EF_DEVICES): EfDevice | null {
  const raw = new URLSearchParams(search).get('device')?.trim()
  if (!raw || raw.length > 64) return null
  const want = raw.toLowerCase()
  return devices.find(d => d.target.toLowerCase() === want) ?? null
}
