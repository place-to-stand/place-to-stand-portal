import assert from 'node:assert/strict'
import test from 'node:test'

import { isScreenshotSizeAllowed, screenshotSize } from './image-size'

const png = (width: number, height: number) => {
  const b = new Uint8Array(33)
  b.set([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
    0x44, 0x52,
  ])
  new DataView(b.buffer).setUint32(16, width)
  new DataView(b.buffer).setUint32(20, height)
  return b
}

const jpeg = (width: number, height: number) =>
  new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    4,
    0,
    0, // APP0, skipped
    0xff,
    0xc0,
    0,
    11,
    8,
    height >> 8,
    height & 255,
    width >> 8,
    width & 255,
    3,
    0,
    0,
    0,
  ])

test('reads PNG and JPEG sizes from the header', () => {
  assert.deepEqual(screenshotSize(png(1440, 900), 'image/png'), {
    width: 1440,
    height: 900,
  })
  assert.deepEqual(screenshotSize(jpeg(2560, 1600), 'image/jpeg'), {
    width: 2560,
    height: 1600,
  })
})

test('a huge picture in a small file is refused', () => {
  assert.equal(isScreenshotSizeAllowed(png(2880, 1800), 'image/png'), true)
  assert.equal(isScreenshotSizeAllowed(png(30000, 30000), 'image/png'), false)
  assert.equal(isScreenshotSizeAllowed(jpeg(9000, 100), 'image/jpeg'), false)
  assert.equal(isScreenshotSizeAllowed(new Uint8Array(10), 'image/png'), false)
})
