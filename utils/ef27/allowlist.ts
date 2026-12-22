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
  /** nRF52 only: how to reach the UF2 bootloader and what the drive is called. */
  uf2?: { enterBootloader: string, driveName: string }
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
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveName: 'RAK4631' },
  },
  {
    target: 'rak_wismesh_pocket',
    name: 'RAK WisMesh Pocket',
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveName: 'RAK4631' },
  },
  {
    target: 'rak_wismeshtag',
    name: 'RAK WisMesh Tag',
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveName: 'RAK4631' },
  },
  {
    target: 't-echo',
    name: 'LILYGO T-Echo',
    uf2: { enterBootloader: 'Press the reset button (the one next to the USB port) twice quickly.', driveName: 'TECHOBOOT' },
  },
  {
    target: 'tracker-t1000-e',
    name: 'Seeed SenseCAP T1000-E',
    uf2: { enterBootloader: 'Hold the button, plug in the magnetic USB cable, then let go when the light stays on.', driveName: 'T1000-E' },
  },
  // Festival-common extras (12-22): only offered because the EF build exists for them.
  { target: 'heltec-wireless-tracker', name: 'Heltec Wireless Tracker (V1.1)' },
  { target: 't-deck', name: 'LILYGO T-Deck' },
  {
    target: 'heltec-mesh-node-t114',
    name: 'Heltec Mesh Node T114',
    uf2: { enterBootloader: 'Press the reset button twice quickly.', driveName: 'HT-n5262' },
  },
  {
    target: 'seeed_xiao_nrf52840_kit',
    name: 'Seeed XIAO nRF52840 kit',
    uf2: { enterBootloader: 'Press the tiny reset button twice quickly.', driveName: 'XIAO-SENSE' },
  },
  // Devices the efmesh site recommends (owner 12-22). Drive names come from the board files
  // (X1: usb_product X1-BOOT; RAK3401 uses the RAK4631 WisBlock bootloader): bench-verify.
  {
    target: 'seeed_mesh_tracker_X1',
    name: 'Seeed SenseCAP MeshTracker X1',
    uf2: { enterBootloader: 'Press the button twice quickly while it is plugged in.', driveName: 'X1-BOOT' },
  },
  {
    // PeakMesh Ultimate / Summit / Altitude / Magnet Mover / Magnet Climber with the "RAK High Power
    // Kit" radio. UNCONFIRMED board: RAK3401 + 1 W booster (the kit the site's DIY fallback names);
    // check on a unit. The "Standard" radio option is probably a RAK4631: pick RAK WisBlock 4631.
    target: 'rak3401-1watt',
    name: 'PeakMesh solar camp node, RAK High Power Kit (RAK3401 1W)',
    uf2: { enterBootloader: 'Open the case and press the reset button on the WisBlock board twice quickly.', driveName: 'RAK4631' },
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
