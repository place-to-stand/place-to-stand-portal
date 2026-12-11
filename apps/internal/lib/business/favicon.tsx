import 'server-only'

import { connection } from 'next/server'
import { ImageResponse } from 'next/og'

import { readFaviconImage } from '@pts/db/business-images'
import { BrandOgMark } from '@pts/portal-ui/brand-og-mark'

import { db } from '@/lib/db'
import { renderPng } from '@/lib/business/render-png'

const isDev = process.env.NODE_ENV === 'development'

type FaviconOptions = {
  /** The built-in icon (`brand-icon-assets.ts`), when none is uploaded. */
  fallbackPngBase64: string
  size: { width: number; height: number }
  bandFontSize: number
  bandPadding: number
}

/**
 * The browser tab or home-screen icon: the business's uploaded icon (Settings
 * → Business, light-mode version first; an SVG is drawn to PNG), else the
 * built-in one. Read per
 * request, so a new upload shows without a deploy. Development composites a
 * DEV band on top (`BrandOgMark`), so a localhost tab is never mistaken for
 * production.
 */
export async function faviconResponse({
  fallbackPngBase64,
  size,
  bandFontSize,
  bandPadding,
}: FaviconOptions): Promise<Response> {
  await connection()

  let uploaded: Awaited<ReturnType<typeof readFaviconImage>> = null
  try {
    // PNG or JPEG out (an SVG drawn to PNG): the page declares the icon a
    // PNG, Apple touch icons take nothing else, and an SVG could run as a page.
    uploaded = await readFaviconImage(db, renderPng)
  } catch (error) {
    console.error(
      'Business icon could not be read; using the built-in one.',
      error
    )
  }

  // Which image this is, for the browser tests: a DEV band changes the
  // bytes, so only a production icon can be compared to the upload.
  const source = {
    'X-Favicon-Source': uploaded ? 'uploaded' : 'built-in',
    'X-Favicon-Band': isDev ? 'dev' : 'none',
  }

  if (isDev) {
    return new ImageResponse(
      <BrandOgMark
        src={uploaded?.dataUrl ?? `data:image/png;base64,${fallbackPngBase64}`}
        width={size.width}
        height={size.height}
        bandFontSize={bandFontSize}
        bandPadding={bandPadding}
      />,
      { ...size, headers: source }
    )
  }

  const body = uploaded?.bytes ?? Buffer.from(fallbackPngBase64, 'base64')
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': uploaded?.contentType ?? 'image/png',
      // Short: the link carries no version, and an upload should show soon.
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      ...source,
    },
  })
}
