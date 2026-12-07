import type { ScreenshotType } from './payload'

/** The widest or tallest screenshot taken in (a 2x 4K screen is 7680). */
const MAX_SCREENSHOT_SIDE = 8000
/**
 * And at most this many pixels: the widget sends none bigger, and six huge
 * pictures from a tiny file would stall the browser that opens the report.
 */
const MAX_SCREENSHOT_PIXELS = 4096 * 4096

const u16be = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!
const u16le = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8)
const u24le = (b: Uint8Array, i: number) =>
  b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16)
const u32be = (b: Uint8Array, i: number) =>
  ((b[i]! << 24) >>> 0) + ((b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!)

/**
 * An image's width and height from its header, without decoding it, so a
 * small file that claims a huge picture is refused before anyone opens it.
 * Null when the header can't be read.
 */
export function screenshotSize(
  bytes: Uint8Array,
  type: ScreenshotType
): { width: number; height: number } | null {
  if (type === 'image/png') {
    // IHDR is always first: width and height at bytes 16 and 20.
    if (bytes.length < 24) return null
    return { width: u32be(bytes, 16), height: u32be(bytes, 20) }
  }
  if (type === 'image/jpeg') {
    let i = 2
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null
      const marker = bytes[i + 1]!
      // SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC).
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        return { height: u16be(bytes, i + 5), width: u16be(bytes, i + 7) }
      }
      i += 2 + u16be(bytes, i + 2)
    }
    return null
  }
  // WebP: RIFF header, then one of three chunk kinds.
  if (bytes.length < 30) return null
  const chunk = String.fromCharCode(...bytes.subarray(12, 16))
  if (chunk === 'VP8 ') {
    return {
      width: u16le(bytes, 26) & 0x3fff,
      height: u16le(bytes, 28) & 0x3fff,
    }
  }
  if (chunk === 'VP8L') {
    const b = bytes
    return {
      width: 1 + (b[21]! | ((b[22]! & 0x3f) << 8)),
      height:
        1 + (((b[22]! & 0xc0) >> 6) | (b[23]! << 2) | ((b[24]! & 0x0f) << 10)),
    }
  }
  if (chunk === 'VP8X') {
    return { width: 1 + u24le(bytes, 24), height: 1 + u24le(bytes, 27) }
  }
  return null
}

/** True when the header is readable and the picture is a sane size. */
export function isScreenshotSizeAllowed(
  bytes: Uint8Array,
  type: ScreenshotType
): boolean {
  const size = screenshotSize(bytes, type)
  return (
    size !== null &&
    size.width > 0 &&
    size.height > 0 &&
    size.width <= MAX_SCREENSHOT_SIDE &&
    size.height <= MAX_SCREENSHOT_SIDE &&
    size.width * size.height <= MAX_SCREENSHOT_PIXELS
  )
}
