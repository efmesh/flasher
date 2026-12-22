// ESP32 browser flashing via esptool-js (same approach as upstream stores/firmwareStore.ts).
// Callers must pass only files returned by fetchVerifiedFile(): the hash check runs
// before navigator.serial.requestPort() is ever called.
import { ESPLoader, Transport, type FlashOptions, type LoaderOptions } from 'esptool-js'
import { convertToBinaryString } from '../fileUtils'

export interface VerifiedImage {
  data: Uint8Array
  offset: number
  label: string
}

export interface FlashHooks {
  log: (line: string) => void
  progress: (percent: number, label: string) => void
}

export class NoPortChosenError extends Error {}

export async function chooseSerialPort(): Promise<SerialPort> {
  if (!('serial' in navigator)) {
    throw new Error('This browser cannot talk to USB devices. Use Chrome or Edge on a computer.')
  }
  try {
    return await navigator.serial.requestPort({})
  }
  catch (e) {
    throw new NoPortChosenError((e as Error)?.message || 'No device chosen')
  }
}

/** Full erase + write. EF settings (userPrefs) apply on first boot after an erase. */
export async function flashEsp32(port: SerialPort, images: VerifiedImage[], hooks: FlashHooks): Promise<void> {
  if (!images.length) throw new Error('Nothing to flash')
  const transport = new Transport(port, true)
  const terminal = {
    clean() {},
    writeLine: (d: string) => hooks.log(d),
    write: (d: string) => hooks.log(d),
  }
  const loader = new ESPLoader(<LoaderOptions>{ transport, baudrate: 115200, terminal, enableTracing: false })
  const chip = await loader.main()
  hooks.log(`Connected: ${chip}`)
  const options: FlashOptions = {
    fileArray: images.map(i => ({ data: convertToBinaryString(i.data), address: i.offset })),
    flashSize: 'keep',
    flashMode: 'keep',
    flashFreq: 'keep',
    eraseAll: true,
    compress: true,
    reportProgress: (index, written, total) => {
      hooks.progress(Math.round((written / total) * 100), images[index]?.label ?? '')
    },
  }
  await loader.writeFlash(options)
  hooks.log('Write done. Restarting the node...')
  await transport.setRTS(true)
  await new Promise(r => setTimeout(r, 100))
  await transport.setRTS(false)
  await transport.disconnect()
}
