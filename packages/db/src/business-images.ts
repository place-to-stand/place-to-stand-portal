import {
  pickBusinessImage,
  readBusinessImage,
  type BusinessImageKind,
  type BusinessImages,
} from './business'
import type { DbClient } from './client'

/**
 * The uploaded logo for places that draw it themselves (the email header, the
 * invoice PDF) and the tab icon. Those take only PNG and JPEG (mail clients
 * drop SVG, the PDF writer can't read it), so an SVG is kept as uploaded and
 * drawn to a PNG for them: the app passes a `RenderPng` (`next/og`), and the
 * email links to `/api/public/business/<kind>/png`. WebP is left out there.
 */

const RASTER_TYPES = ['image/png', 'image/jpeg'] as const
const DRAWABLE_TYPES = [...RASTER_TYPES, 'image/svg+xml'] as const

type DrawableType = (typeof DRAWABLE_TYPES)[number]

/** Draws an SVG data URL to PNG bytes at the given size (`BusinessImageCanvas`). */
export type RenderPng = (
  svgDataUrl: string,
  size: PngSize
) => Promise<Uint8Array>

/** The PNG drawn from an SVG: canvas size, and the image centred in it. */
export type PngSize = {
  width: number
  height: number
  drawWidth: number
  drawHeight: number
}

/**
 * Keeps the last few drawings, so each uploaded SVG is drawn once per server
 * instance (emails, PDFs and the tab icon ask again and again). Keyed by the
 * image itself, so a new upload draws afresh.
 */
export function withPngCache(render: RenderPng): RenderPng {
  const drawn = new Map<string, Promise<Uint8Array>>()
  return (svgDataUrl, size) => {
    const key = `${size.width}x${size.height}|${svgDataUrl}`
    const hit = drawn.get(key)
    if (hit) return hit
    const png = render(svgDataUrl, size)
    // A failed drawing is not kept: the next ask tries again.
    png.catch(() => drawn.delete(key))
    if (drawn.size >= 8) drawn.delete(drawn.keys().next().value as string)
    drawn.set(key, png)
    return png
  }
}

/** Logos are drawn 192px tall, icons 512px square: sharp on any screen. */
const LOGO_HEIGHT = 192
const LOGO_MAX_WIDTH = 1536
const ICON_SIDE = 512

export type DrawableLogo = {
  kind: BusinessImageKind
  dataUrl: string
  contentType: DrawableType
  /** Pixel size: a raster's own, an SVG's drawn PNG size. */
  width: number
  height: number
}

/**
 * The logo made for a light or dark ground (no fallback to the other version:
 * these grounds never change), when it is a PNG, JPEG or SVG whose size can
 * be read; otherwise null, and the caller prints the name instead.
 */
export async function readDrawableLogo(
  db: DbClient,
  images: BusinessImages,
  ground: 'light' | 'dark'
): Promise<DrawableLogo | null> {
  const drawable = Object.fromEntries(
    Object.entries(images).map(([kind, type]) => [
      kind,
      type && (DRAWABLE_TYPES as readonly string[]).includes(type)
        ? type
        : null,
    ])
  ) as BusinessImages
  const kind = pickBusinessImage(drawable, 'logo', ground, { fallback: false })
  if (!kind) return null

  const parsed = parseDataUrl(await readBusinessImage(db, kind))
  if (!parsed) return null
  const { dataUrl, contentType, bytes } = parsed
  if (contentType === 'image/svg+xml') {
    const size = pngSizeForSvg(bytes, 'logo')
    if (!size) return null
    return {
      kind,
      dataUrl,
      contentType,
      width: size.width,
      height: size.height,
    }
  }
  if (contentType !== 'image/png' && contentType !== 'image/jpeg') return null
  const size = rasterSize(bytes, contentType)
  if (!size) return null
  return { kind, dataUrl, contentType, ...size }
}

function parseDataUrl(value: string | null): {
  dataUrl: string
  contentType: string
  bytes: Uint8Array
} | null {
  const match = value
    ? /^data:([a-z+/.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(value)
    : null
  if (!value || !match) return null
  return {
    dataUrl: value,
    contentType: match[1],
    bytes: decodeBase64(match[2]),
  }
}

/** An SVG's own width and height, from its attributes or else its viewBox. */
export function svgSize(
  bytes: Uint8Array
): { width: number; height: number } | null {
  const text = new TextDecoder().decode(bytes.subarray(0, 4096))
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0]
  if (!tag) return null
  const attr = (name: string) =>
    Number.parseFloat(
      new RegExp(`\\s${name}\\s*=\\s*["']\\s*([\\d.]+)(px)?\\s*["']`, 'i').exec(
        tag
      )?.[1] ?? ''
    )
  const box = /\sviewBox\s*=\s*["']([^"']+)["']/i
    .exec(tag)?.[1]
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  if (box && box.length === 4 && box[2] > 0 && box[3] > 0) {
    return { width: box[2], height: box[3] }
  }
  return sized(attr('width'), attr('height'))
}

/**
 * The PNG an SVG is drawn to: logos 192px tall in their own shape (at most
 * 1536 wide), icons 512px square with the image centred. Null when the SVG
 * names no size.
 */
export function pngSizeForSvg(
  bytes: Uint8Array,
  shape: 'logo' | 'icon'
): PngSize | null {
  const own = svgSize(bytes)
  if (!own) return null
  const ratio = own.width / own.height
  if (shape === 'icon') {
    const fit = Math.min(ICON_SIDE / own.width, ICON_SIDE / own.height)
    return {
      width: ICON_SIDE,
      height: ICON_SIDE,
      drawWidth: Math.max(1, Math.round(own.width * fit)),
      drawHeight: Math.max(1, Math.round(own.height * fit)),
    }
  }
  let width = Math.round(LOGO_HEIGHT * ratio)
  let height = LOGO_HEIGHT
  if (width > LOGO_MAX_WIDTH) {
    width = LOGO_MAX_WIDTH
    height = Math.max(1, Math.round(width / ratio))
  }
  width = Math.max(1, width)
  return { width, height, drawWidth: width, drawHeight: height }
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
const cached = new Map<string, { at: number; logo: DrawableLogo | null }>()
const CACHE_MS = 60_000

async function cachedLogo(
  db: DbClient,
  identity: { images: BusinessImages; updatedAt: string | null },
  ground: 'light' | 'dark'
): Promise<DrawableLogo | null> {
  const key = `${identity.updatedAt ?? ''}|${ground}`
  const hit = cached.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.logo
  const logo = await readDrawableLogo(db, identity.images, ground)
  // Older versions never come back: keep the map to the current few.
  if (cached.size >= 4) cached.clear()
  cached.set(key, { at: Date.now(), logo })
  return logo
}

/**
 * The email masthead logo (`EmailBrand.logo`): the dark-mode version, the
 * masthead being near-black, as a URL on `origin` (the internal portal,
 * which serves the uploads; an SVG through its `/png` route). Null when no
 * PNG, JPEG or SVG dark-mode logo is uploaded.
 */
export async function emailLogoFor(
  db: DbClient,
  identity: { images: BusinessImages; updatedAt: string | null },
  origin: string
): Promise<{ url: string; width: number; height: number } | null> {
  const logo = await cachedLogo(db, identity, 'dark')
  if (!logo) return null
  const v = identity.updatedAt
    ? `?v=${encodeURIComponent(identity.updatedAt)}`
    : ''
  const png = logo.contentType === 'image/svg+xml' ? '/png' : ''
  return {
    url: `${origin.replace(/\/+$/, '')}/api/public/business/${logo.kind}${png}${v}`,
    width: logo.width,
    height: logo.height,
  }
}

/**
 * The invoice PDF logo (`InvoiceIssuer.logo`): the light-mode version, the
 * page being white; an SVG drawn to PNG by `renderPng`. Null when no PNG,
 * JPEG or SVG light-mode logo is uploaded.
 */
export async function invoiceLogoFor(
  db: DbClient,
  identity: { images: BusinessImages; updatedAt: string | null },
  renderPng: RenderPng
): Promise<{
  dataUrl: string
  format: 'PNG' | 'JPEG'
  width: number
  height: number
} | null> {
  const logo = await cachedLogo(db, identity, 'light')
  if (!logo) return null
  if (logo.contentType === 'image/svg+xml') {
    const parsed = parseDataUrl(logo.dataUrl)
    const size = parsed && pngSizeForSvg(parsed.bytes, 'logo')
    if (!size) return null
    const png = await renderPng(logo.dataUrl, size)
    return {
      dataUrl: `data:image/png;base64,${encodeBase64(png)}`,
      format: 'PNG',
      width: size.width,
      height: size.height,
    }
  }
  return {
    dataUrl: logo.dataUrl,
    format: logo.contentType === 'image/png' ? 'PNG' : 'JPEG',
    width: logo.width,
    height: logo.height,
  }
}

/**
 * The uploaded icon for the browser tab and home screen: the light-mode
 * version, else the dark one, as PNG or JPEG bytes (the Apple touch icon
 * takes nothing else, and an SVG served there could run as a page). An SVG
 * is drawn to a 512px PNG by `renderPng`. Null when none fits: the caller
 * serves the built-in icon.
 */
export async function readFaviconImage(
  db: DbClient,
  renderPng: RenderPng
): Promise<{ contentType: string; dataUrl: string; bytes: Uint8Array } | null> {
  for (const kind of ['icon', 'icon-dark'] as const) {
    const parsed = parseDataUrl(await readBusinessImage(db, kind))
    if (!parsed) continue
    if ((RASTER_TYPES as readonly string[]).includes(parsed.contentType)) {
      return parsed
    }
    if (parsed.contentType !== 'image/svg+xml') continue
    const size = pngSizeForSvg(parsed.bytes, 'icon')
    if (!size) continue
    const bytes = await renderPng(parsed.dataUrl, size)
    return {
      contentType: 'image/png',
      dataUrl: `data:image/png;base64,${encodeBase64(bytes)}`,
      bytes,
    }
  }
  return null
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}
