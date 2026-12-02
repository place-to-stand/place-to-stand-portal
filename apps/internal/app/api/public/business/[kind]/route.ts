// permission: public — the business logo, shown before anyone signs in

import { NextResponse } from 'next/server'

import { isBusinessImageKind, readBusinessImage } from '@pts/db/business'

import { db } from '@/lib/db'
import { decodeImageDataUrl } from '@/lib/business/images'

/**
 * The business's uploaded logo or icon, light or dark version (Settings →
 * Business): `logo`, `logo-dark`, `icon`, `icon-dark`. Public, because
 * share pages and sign-in screens show it before anyone signs in; it is the
 * same image the business prints on its invoices. The app's links carry `?v=`
 * with the last save time, so those cache for good; a bare link for minutes.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/api/public/business/[kind]'>
) {
  const { kind } = await params
  if (!isBusinessImageKind(kind)) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 })
  }

  const decoded = decodeImageDataUrl(await readBusinessImage(db, kind))
  if (!decoded) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 })
  }

  return new NextResponse(new Uint8Array(decoded.bytes), {
    headers: {
      'Content-Type': decoded.contentType,
      // Only a versioned link is safe to cache for good (Vercel's CDN too,
      // s-maxage): a bare one must show a new upload or a removal within
      // minutes.
      'Cache-Control': new URL(request.url).searchParams.has('v')
        ? 'public, max-age=31536000, s-maxage=31536000, immutable'
        : 'public, max-age=300',
      // An uploaded SVG could carry script; never let it run as a page.
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
      // Opened directly, an SVG downloads instead of rendering as a page, so
      // nothing in it can run on this domain whatever other CSP applies.
      // <img> ignores this header.
      ...(decoded.contentType === 'image/svg+xml'
        ? { 'Content-Disposition': 'attachment; filename="' + kind + '.svg"' }
        : {}),
    },
  })
}
