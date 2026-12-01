import { escapeHtml } from '@/lib/cli/markdown'

/**
 * A visitor's message as lead notes (TipTap HTML): every character escaped,
 * so nothing typed on the public form becomes markup. Blank lines start a
 * paragraph; single line breaks stay line breaks.
 */
export function submissionMessageToNotesHtml(
  message: string | null
): string | null {
  const text = message?.replace(/\r\n?/g, '\n').trim()
  if (!text) return null
  return text
    .split(/\n\s*\n/)
    .map(
      paragraph =>
        `<p>${paragraph
          .split('\n')
          .map(line => escapeHtml(line))
          .join('<br>')}</p>`
    )
    .join('')
}

const NAME_MAX = 160
const EMAIL_MAX = 160
const COMPANY_MAX = 160
const WEBSITE_MAX = 255

type SubmissionContact = {
  contactName: string | null
  contactEmail: string | null
  contactCompany: string | null
  contactWebsite: string | null
  message: string | null
}

/**
 * The lead fields Turn into lead fills from what a visitor typed. The public
 * form must not decide anyone's place in the directory, so the company and
 * website are only linked for a new person and never to the staff company;
 * what isn't linked, or doesn't fit a lead's limits, goes into the notes
 * so nothing is lost.
 */
export function submissionLeadFields(
  submission: SubmissionContact,
  options: { knownPerson: boolean; staffCompany: boolean }
) {
  const name = submission.contactName?.trim() || null
  const rawEmail = submission.contactEmail?.trim() || null
  const email = rawEmail && rawEmail.length <= EMAIL_MAX ? rawEmail : null
  const company = submission.contactCompany?.trim() || null
  const website = submission.contactWebsite?.trim() || null
  const linkCompany = !options.knownPerson && !options.staffCompany

  const extra: string[] = []
  if (rawEmail && !email) extra.push(`Email: ${rawEmail}`)
  if (company && (!linkCompany || company.length > COMPANY_MAX)) {
    extra.push(`Company: ${company}`)
  }
  const linkedWebsite =
    linkCompany && website && website.length <= WEBSITE_MAX ? website : null
  if (website && !linkedWebsite) extra.push(`Website: ${website}`)

  const contactName = (name ?? rawEmail)?.slice(0, NAME_MAX) ?? null
  if (name && name.length > NAME_MAX) extra.unshift(`Name: ${name}`)

  const message = submissionMessageToNotesHtml(submission.message)
  const details = extra.length
    ? `<p>${extra.map(line => escapeHtml(line)).join('<br>')}</p>`
    : ''
  return {
    contactName,
    contactEmail: email,
    companyName:
      linkCompany && company && company.length <= COMPANY_MAX ? company : null,
    companyWebsite: linkedWebsite,
    notes: details + (message ?? '') || null,
  }
}
