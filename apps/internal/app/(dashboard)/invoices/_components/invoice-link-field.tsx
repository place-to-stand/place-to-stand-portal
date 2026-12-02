'use client'

import { useId } from 'react'
import { Check, Copy, ExternalLink, SquareArrowOutUpRight } from 'lucide-react'

import { Input } from '@placetostand/ui/input'
import { Label } from '@placetostand/ui/label'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { useCopyTick } from '@/lib/clipboard/use-copy-tick'
import { invoicePreviewHref, invoiceShareHref } from '@/lib/invoices/links'

/**
 * The client's link, read-only. There is nothing to turn on or off here:
 * sending makes it live and reverting to draft takes it down. A draft
 * (`shareToken` null) keeps the field's footprint with a placeholder, so the
 * panel doesn't jump when the invoice is sent, and its open button previews
 * the page as the client will see it instead.
 */
export function InvoiceLinkField({
  invoiceId,
  shareToken,
}: {
  invoiceId: string
  shareToken: string | null
}) {
  // Ids per sheet: two sheets of a kind can be open in the stack.
  const invoiceClientLinkId = useId()
  const url = shareToken
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}${invoiceShareHref(shareToken)}`
    : null

  const { copied, copy: handleCopy } = useCopyTick(url)

  return (
    <div className='space-y-2'>
      <Label htmlFor={invoiceClientLinkId} className='font-medium'>
        Public link
      </Label>
      <div className='flex items-center gap-1'>
        {url ? (
          <Input
            id={invoiceClientLinkId}
            value={url}
            readOnly
            className='text-xs'
          />
        ) : (
          <p
            id={invoiceClientLinkId}
            className='text-muted-foreground flex h-9 w-full min-w-0 items-center rounded-md border border-dashed px-3 text-xs'
          >
            Created when you send the invoice.
          </p>
        )}
        <RowActionButton
          type='button'
          label='Copy link'
          icon={copied ? <Check className='text-success' /> : <Copy />}
          onClick={handleCopy}
          disabled={!url}
        />
        {url ? (
          <RowActionButton
            type='button'
            label='Open link'
            icon={<ExternalLink />}
            onClick={() => window.open(url, '_blank')}
          />
        ) : (
          <RowActionButton
            type='button'
            label='Preview as client'
            icon={<SquareArrowOutUpRight />}
            onClick={() => window.open(invoicePreviewHref(invoiceId), '_blank')}
          />
        )}
      </div>
    </div>
  )
}
