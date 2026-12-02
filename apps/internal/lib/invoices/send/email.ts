import 'server-only'

import {
  invoiceEmail,
  type EmailBrand,
  type InvoiceEmailArgs,
  type RenderedEmail,
} from '@pts/email'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { formatCurrency } from '@placetostand/ui/numbers'

import { invoiceEmailedEvent } from '@/lib/activity/events'
import { logActivity } from '@/lib/activity/logger'
import { assertAdmin } from '@/lib/auth/permissions'
import type { AppUser } from '@/lib/auth/session'
import { sendEmail } from '@/lib/email/send'
import {
  emailBrandForBusiness,
  getBusinessIdentity,
  getEmailSender,
} from '@/lib/business/identity'
import { BadRequestError, NotFoundError } from '@/lib/errors/http'
import { resolvePortalOrigin } from '@/lib/form-submissions/delivery/addresses'
import {
  fetchContactsForClient,
  type ClientContactRow,
} from '@/lib/queries/companies/billing/contacts'
import { fetchActiveStaff, type StaffMember } from '@/lib/users/staff'

import {
  reserveShareToken,
  fetchSendableInvoice,
  markInvoiceSent,
  todayIsoDate,
  type SendableInvoice,
} from './mark-sent'

/** Statuses an invoice can be emailed from; a draft is also marked sent. */
const EMAILABLE_STATUSES = new Set(['DRAFT', 'SENT', 'VIEWED'])

type InvoiceEmailContact = {
  id: string
  name: string
  email: string
  isPrimary: boolean
}

/**
 * Everything in the email except what the admin writes. The dialog renders
 * its live preview from these with the same `invoiceEmail` template the send
 * uses, so the preview cannot drift from what goes out.
 */
type InvoiceEmailFacts = Omit<InvoiceEmailArgs, 'subject' | 'message'>

/** What the send dialog opens with: every field prefilled, all editable. */
export type InvoiceEmailDraft = {
  invoiceNumber: string
  clientName: string
  /** Formatted, for the dialog's description. */
  amountDue: string
  facts: InvoiceEmailFacts
  /** Labelled "(you)" in the Cc picker. */
  senderEmail: string
  /** SENT or VIEWED: this is a reminder and the status will not change. */
  isResend: boolean
  contacts: InvoiceEmailContact[]
  staff: StaffMember[]
  to: string[]
  cc: string[]
  subject: string
  message: string
}

type InvoiceEmailInput = {
  to: string[]
  cc: string[]
  subject: string
  message: string
}

async function loadEmailableInvoice(
  invoiceId: string
): Promise<SendableInvoice & { invoiceNumber: string }> {
  const invoice = await fetchSendableInvoice(invoiceId)
  if (!invoice) throw new NotFoundError('Invoice not found.')
  if (!EMAILABLE_STATUSES.has(invoice.status)) {
    throw new BadRequestError(
      'Only draft, sent, or viewed invoices can be emailed.'
    )
  }
  if (!invoice.invoiceNumber) {
    throw new BadRequestError('Invoice is missing an invoice number.')
  }
  return { ...invoice, invoiceNumber: invoice.invoiceNumber }
}

/**
 * The primary contact is addressed by default. With no primary set, a client
 * with exactly one contact gets that contact; otherwise nobody is pre-checked
 * and the admin picks.
 */
function defaultRecipients(contacts: ClientContactRow[]): ClientContactRow[] {
  const primary = contacts.filter(contact => contact.isPrimary)
  if (primary.length > 0) return primary
  return contacts.length === 1 ? contacts : []
}

function firstName(name: string | null | undefined): string | null {
  return name?.trim().split(/\s+/)[0] || null
}

export async function buildInvoiceEmailDraft(
  user: AppUser,
  invoiceId: string
): Promise<InvoiceEmailDraft> {
  assertAdmin(user)

  const invoice = await loadEmailableInvoice(invoiceId)
  const [clientContacts, staff, business] = await Promise.all([
    fetchContactsForClient(invoice.companyId),
    fetchActiveStaff(),
    getBusinessIdentity(),
  ])
  // Only contacts with an email can be sent the invoice.
  const contacts = clientContacts.filter(
    (contact): contact is typeof contact & { email: string } => !!contact.email
  )

  const addressed = defaultRecipients(contacts)
  const greeting = firstName(addressed[0]?.name) ?? 'there'
  const signOff = firstName(user.full_name) ?? business.name
  const amount = formatCurrency(invoice.total)
  const isResend = invoice.status !== 'DRAFT'

  const opening = isResend
    ? `A quick reminder that invoice ${invoice.invoiceNumber} for ${amount} is still open. You can view it and pay online with the button below.`
    : `Here's invoice ${invoice.invoiceNumber} for ${amount}. You can view the details and pay online with the button below.`

  return {
    invoiceNumber: invoice.invoiceNumber,
    clientName: invoice.clientName ?? 'Client',
    amountDue: amount,
    // A draft has no live link yet; the preview's button only needs an href.
    facts: emailFacts(
      user,
      invoice,
      invoice.shareToken ?? 'preview',
      await emailBrandForBusiness(business)
    ),
    senderEmail: user.email.toLowerCase(),
    isResend,
    contacts: contacts.map(contact => ({
      id: contact.id,
      name: contact.name,
      email: contact.email.toLowerCase(),
      isPrimary: contact.isPrimary,
    })),
    staff,
    to: addressed.flatMap(contact =>
      contact.email ? [contact.email.toLowerCase()] : []
    ),
    // Resend leaves no copy in anyone's Sent folder, so the sender is copied.
    cc: [user.email.toLowerCase()],
    subject: isResend
      ? `Reminder: invoice ${invoice.invoiceNumber} from ${business.name}`
      : `Invoice ${invoice.invoiceNumber} from ${business.name}`,
    message: `Hi ${greeting},\n\n${opening}\n\nThanks,\n${signOff}`,
  }
}

function emailFacts(
  user: AppUser,
  invoice: SendableInvoice & { invoiceNumber: string },
  shareToken: string,
  brand: EmailBrand
): InvoiceEmailFacts {
  return {
    clientName: invoice.clientName ?? 'Client',
    invoiceNumber: invoice.invoiceNumber,
    amountDue: formatCurrency(invoice.total),
    // A draft is issued the moment it sends, so the email says today.
    issuedDate: formatCalendarDate(invoice.issuedDate ?? todayIsoDate()) ?? '',
    viewUrl: `${resolvePortalOrigin()}/share/invoices/${shareToken}`,
    replyTo: user.email,
    brand,
  }
}

function renderFor(
  user: AppUser,
  invoice: SendableInvoice & { invoiceNumber: string },
  input: Pick<InvoiceEmailInput, 'subject' | 'message'>,
  shareToken: string,
  brand: EmailBrand
): RenderedEmail {
  return invoiceEmail({
    ...emailFacts(user, invoice, shareToken, brand),
    ...input,
  })
}

/**
 * Emails the invoice through Resend, then — for a draft — marks it sent,
 * which is what makes the emailed link live. Nothing a client can reach
 * changes until Resend has accepted the message: a failed send leaves a draft
 * a private draft. `requestId` (one per dialog open) keys Resend's
 * idempotency, so a retry after a lost response cannot send twice.
 */
export async function emailInvoice(
  user: AppUser,
  invoiceId: string,
  input: InvoiceEmailInput,
  requestId: string
): Promise<{ invoiceNumber: string; markedSent: boolean }> {
  assertAdmin(user)

  if (input.to.length === 0) {
    throw new BadRequestError('Add at least one recipient before sending.')
  }
  if (!input.subject.trim()) {
    throw new BadRequestError('Add a subject before sending.')
  }

  const invoice = await loadEmailableInvoice(invoiceId)
  const shareToken = await reserveShareToken(invoice)
  const sender = await getEmailSender()
  const rendered = renderFor(user, invoice, input, shareToken, sender.brand)
  const recipients = { to: input.to, cc: input.cc }

  await sendEmail({
    from: sender.from,
    to: input.to,
    cc: input.cc.filter(email => !input.to.includes(email)),
    replyTo: user.email,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    idempotencyKey: `invoice-email:${invoice.id}:${requestId}`,
  })

  if (invoice.status === 'DRAFT') {
    await markInvoiceSent(user, { ...invoice, shareToken }, recipients)
    return { invoiceNumber: invoice.invoiceNumber, markedSent: true }
  }

  const event = invoiceEmailedEvent({
    invoiceNumber: invoice.invoiceNumber,
    clientName: invoice.clientName,
    total: invoice.total,
    recipients,
  })
  await logActivity({
    actorId: user.id,
    actorRole: user.role,
    verb: event.verb,
    summary: event.summary,
    targetType: 'INVOICE',
    targetId: invoice.id,
    targetCompanyId: invoice.companyId,
    metadata: event.metadata,
  })

  return { invoiceNumber: invoice.invoiceNumber, markedSent: false }
}
