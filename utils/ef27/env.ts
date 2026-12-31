// Can this browser install firmware? Checked on load, so a phone never sees "install" buttons that can't work.
// Flashing needs Web Serial (ESP32) or a computer's file drive (nRF52 drag-and-drop): both mean a computer.

export type FlashSupport = 'ok' | 'phone' | 'browser'

/** Our three picks (the site's Recommended Hardware page): shown first-class in the device list. */
export const EF_PICKS: readonly string[] = ['seeed_mesh_tracker_X1', 'rak_wismeshtag', 'tracker-t1000-e']

export function flashSupport(env: { hasSerial: boolean, userAgent?: string }): FlashSupport {
  const ua = env.userAgent ?? ''
  // iPadOS reports a Mac user agent; it never has Web Serial either, so it lands in 'browser' below.
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return 'phone'
  return env.hasSerial ? 'ok' : 'browser'
}
