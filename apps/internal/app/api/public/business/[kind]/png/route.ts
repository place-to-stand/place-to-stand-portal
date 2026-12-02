// permission: public — the business logo as PNG, for email clients

import { NextResponse } from 'next/server'

import { isBusinessImageKind, readBusinessImage } from '@pts/db/business'
import { pngSizeForSvg } from '@pts/db/business-images'

import { decodeImageDataUrl } from '@/lib/business/images'
import { renderPng } from '@/lib/business/render-png'
import { db } from '@/lib/db'

/**
 * The uploaded logo or icon as a PNG, for mail clients, which drop SVG: an
 * SVG is drawn to PNG (logos 192px tall, icons 512px), a PNG or JPEG is
 * served as it is. Public and cached long like `../route.ts`: links carry
 * `?v=` with the last save time.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/api/public/business/[kind]/png'>
) {
  const { kind } = await params
  if (!isBusinessImageKind(kind)) return notFound()

  const dataUrl = await readBusinessImage(db, kind)
  const decoded = decodeImageDataUrl(dataUrl)
  if (!dataUrl || !decoded) return notFound()

  let body: Uint8Array = new Uint8Array(decoded.bytes)
  let contentType: string = decoded.contentType
  if (decoded.contentType === 'image/svg+xml') {
    const size = pngSizeForSvg(body, kind.startsWith('icon') ? 'icon' : 'logo')
    if (!size) return notFound()
    body = await renderPng(dataUrl, size)
    contentType = 'image/png'
  } else if (contentType !== 'image/png' && contentType !== 'image/jpeg') {
    return notFound()
  }

  return new NextResponse(body.slice(), {
    headers: {
      'Content-Type': contentType,
      // With a version, Vercel's CDN keeps it too (s-maxage), so a drawing
      // is made once per upload; without one, a new upload must show.
      'Cache-Control': new URL(request.url).searchParams.has('v')
        ? 'public, max-age=31536000, s-maxage=31536000, immutable'
        : 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

function notFound() {
  return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 })
}
