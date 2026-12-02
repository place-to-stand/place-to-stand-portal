import {
  pickBusinessImage,
  readBusinessImage,
  type BusinessImageKind,
  type BusinessImages,
} from './business'
import type { DbClient } from './client'

/**
 * The uploaded logo for places that draw it themselves (the email header, the
 * invoice PDF), with its size. Those only take PNG and JPEG: mail clients drop
 * SVG and the PDF writer can't read SVG or WebP.
 */

const RASTER_TYPES = ['image/png', 'image/jpeg'] as const

export type RasterLogo = {
  kind: BusinessImageKind
  /** `data:image/png;base64,…` or JPEG. */
  dataUrl: string
  contentType: (typeof RASTER_TYPES)[number]
  /** Pixel size, from the file's own header. */
  width: number
  height: number
}

/**
 * The logo made for a light or dark ground (no fallback to the other version:
 * these grounds never change), when it is a PNG or JPEG whose size can be
 * read; otherwise null, and the caller prints the name instead.
 */
export async function readRasterLogo(
  db: DbClient,
  images: BusinessImages,
  ground: 'light' | 'dark'
): Promise<RasterLogo | null> {
  const raster = Object.fromEntries(
    Object.entries(images).map(([kind, type]) => [
      kind,
      type && (RASTER_TYPES as readonly string[]).includes(type) ? type : null,
    ])
  ) as BusinessImages
  const kind = pickBusinessImage(raster, 'logo', ground, { fallback: false })
  if (!kind) return null

  const dataUrl = await readBusinessImage(db, kind)
  const match = dataUrl
    ? /^data:(image\/png|image\/jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
    : null
  if (!dataUrl || !match) return null

  const contentType = match[1] as RasterLogo['contentType']
  const size = rasterSize(decodeBase64(match[2]), contentType)
  if (!size) return null
  return { kind, dataUrl, contentType, ...size }
}

/** Width and height from a PNG's IHDR or a JPEG's start-of-frame marker. */
export function rasterSize(
  bytes: Uint8Array,
  contentType: 'image/png' | 'image/jpeg'
): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (contentType === 'image/png') {
    // 8-byte signature, then the IHDR chunk: length, "IHDR", width, height.
    if (bytes.length < 24 || view.getUint32(12) !== 0x49484452) return null
    return sized(view.getUint32(16), view.getUint32(20))
  }

  if (bytes.length < 4 || view.getUint16(0) !== 0xffd8) return null
  let offset = 2
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null
    const marker = bytes[offset + 1]
    // Padding bytes between markers.
    if (marker === 0xff) {
      offset += 1
      continue
    }
    const length = view.getUint16(offset + 2)
    // SOF0–SOF15, less DHT (C4), JPG (C8) and DAC (CC): these carry the size.
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      return sized(view.getUint16(offset + 7), view.getUint16(offset + 5))
    }
    offset += 2 + length
  }
  return null
}

function decodeBase64(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0))
}

function sized(width: number, height: number) {
  return width > 0 && height > 0 ? { width, height } : null
}

/**
 * Logos read in the last minute, by version (the last Business save) and
 * ground, so a run of emails reads the image once.
 */
const cached = new Map<string, { at: number; logo: RasterLogo | null }>()
const CACHE_MS = 60_000

async function cachedRasterLogo(
  db: DbClient,
  identity: { images: BusinessImages; updatedAt: string | null },
  ground: 'light' | 'dark'
): Promise<RasterLogo | null> {
  const key = `${identity.updatedAt ?? ''}|${ground}`
  const hit = cached.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.logo
  const logo = await readRasterLogo(db, identity.images, ground)
  // Older versions never come back: keep the map to the current few.
  if (cached.size >= 4) cached.clear()
  cached.set(key, { at: Date.now(), logo })
  return logo
}

/**
 * The email masthead logo (`EmailBrand.logo`): the dark-mode version, the
 * masthead being near-black, as a URL on `origin` (the internal portal,
 * which serves the uploads). Null when no PNG or JPEG logo is uploaded.
 */
export async function emailLogoFor(
  db: DbClient,
  identity: { images: BusinessImages; updatedAt: string | null },
  origin: string
): Promise<{ url: string; width: number; height: number } | null> {
  const logo = await cachedRasterLogo(db, identity, 'dark')
  if (!logo) return null
  const v = identity.updatedAt
    ? `?v=${encodeURIComponent(identity.updatedAt)}`
    : ''
  return {
    url: `${origin.replace(/\/+$/, '')}/api/public/business/${logo.kind}${v}`,
    width: logo.width,
    height: logo.height,
  }
}

/**
 * The invoice PDF logo (`InvoiceIssuer.logo`): the light-mode version, the
 * page being white. Null when no PNG or JPEG light-mode logo is uploaded.
 */
export async function invoiceLogoFor(
  db: DbClient,
  identity: { images: BusinessImages; updatedAt: string | null }
): Promise<{
  dataUrl: string
  format: 'PNG' | 'JPEG'
  width: number
  height: number
} | null> {
  const logo = await cachedRasterLogo(db, identity, 'light')
  if (!logo) return null
  return {
    dataUrl: logo.dataUrl,
    format: logo.contentType === 'image/png' ? 'PNG' : 'JPEG',
    width: logo.width,
    height: logo.height,
  }
}

/**
 * The uploaded icon for the browser tab and home screen: the light-mode
 * version, else the dark one. `raster` limits it to PNG and JPEG (the Apple
 * touch icon takes nothing else). Null when none fits, or the database is
 * away: the caller serves the built-in icon.
 */
export async function readFaviconImage(
  db: DbClient,
  { raster }: { raster: boolean }
): Promise<{ contentType: string; dataUrl: string; bytes: Uint8Array } | null> {
  for (const kind of ['icon', 'icon-dark'] as const) {
    const dataUrl = await readBusinessImage(db, kind)
    const match = dataUrl
      ? /^data:([a-z+/.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
      : null
    if (!dataUrl || !match) continue
    const contentType = match[1]
    if (raster && !(RASTER_TYPES as readonly string[]).includes(contentType)) {
      continue
    }
    return { contentType, dataUrl, bytes: decodeBase64(match[2]) }
  }
  return null
}
