// In-browser integrity checks. Nothing is flashed or offered for download unless these pass.

export class IntegrityError extends Error {
  constructor(message: string, readonly expected: string, readonly actual: string) {
    super(message)
    this.name = 'IntegrityError'
  }
}

const HEX64 = /^[0-9a-f]{64}$/

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const view = data instanceof Uint8Array ? data : new Uint8Array(data)
  const digest = await crypto.subtle.digest('SHA-256', view)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Throws IntegrityError unless `data` has exactly the expected sha256 (and size, when given).
 * An expected hash that is not 64 lowercase hex characters is itself a refusal.
 */
export async function verifySha256(
  data: ArrayBuffer | Uint8Array,
  expectedSha256: string,
  label: string,
  expectedSize?: number,
): Promise<void> {
  const expected = (expectedSha256 || '').toLowerCase()
  if (!HEX64.test(expected)) {
    throw new IntegrityError(`${label}: the manifest has no valid sha256, so it will not be used.`, expected, '')
  }
  const size = data.byteLength
  if (expectedSize !== undefined && size !== expectedSize) {
    throw new IntegrityError(`${label}: size is ${size} bytes, expected ${expectedSize}.`, String(expectedSize), String(size))
  }
  const actual = await sha256Hex(data)
  if (actual !== expected) {
    throw new IntegrityError(`${label}: sha256 does not match the EF manifest.`, expected, actual)
  }
}
