import { NextResponse } from 'next/server'

import { assertAdmin } from '@/lib/auth/permissions'
import { renderSamplePdf } from '@/lib/pdf/catalog'
import { authorizeRoute } from '@/lib/auth/guard'
import { buildContentDispositionHeader } from '@/lib/http/content-disposition'

/**
 * GET /api/templates/pdf/[id]?variant=<key>
 *
 * Serves a PDF template rendered with placeholder data, inline, for the
 * Reference → PDFs preview. Never touches real records.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/api/templates/pdf/[id]'>
) {
  const { user, denied } = await authorizeRoute('settings.templates')
  if (denied) return denied
  assertAdmin(user)

  const { id } = await params
  const variant = new URL(request.url).searchParams.get('variant') ?? ''

  const pdf = await renderSamplePdf(id, variant)

  if (!pdf) {
    return NextResponse.json(
      { ok: false, error: 'Unknown PDF template' },
      { status: 404 }
    )
  }

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': buildContentDispositionHeader({
        disposition: 'inline',
        filename: `${id}-${variant}-sample.pdf`,
      }),
      'Cache-Control': 'private, no-store',
    },
  })
}
