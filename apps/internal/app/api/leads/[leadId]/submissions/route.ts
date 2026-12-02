import { NextResponse } from 'next/server'

import { authorizeRoute } from '@/lib/auth/guard'
import { fetchLeadFormSubmissions } from '@/lib/data/form-submissions'
import { UUID_PATTERN } from '@/lib/sheets/entities'

/**
 * GET /api/leads/[leadId]/submissions
 *
 * The website submissions a lead was made from, for the lead sheet's Linked
 * submission cards.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/leads/[leadId]/submissions'>
) {
  const { user, denied } = await authorizeRoute('submissions.manage')
  if (denied) return denied
  const { leadId } = await params
  if (!UUID_PATTERN.test(leadId)) {
    return NextResponse.json(
      { ok: false, error: 'Lead not found' },
      { status: 404 }
    )
  }
  const submissions = await fetchLeadFormSubmissions(user, leadId)
  return NextResponse.json({ ok: true, data: submissions })
}
