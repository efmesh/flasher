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
