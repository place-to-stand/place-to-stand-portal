import { CircleCheck, X } from 'lucide-react'

import { RowActionButton } from '@placetostand/ui/row-action-button'

/** The thank-you after a report is in, with the site's link to it if any. */
export function SentNote({
  side,
  link,
  recipient,
  onClose,
}: {
  side: 'left' | 'right'
  link: { label: string; href: string } | null
  recipient: string
  onClose: () => void
}) {
  return (
    <div
      className='bg-popover text-popover-foreground animate-in fade-in-0 zoom-in-95 fixed bottom-4 flex w-[360px] max-w-[calc(100vw-2rem)] items-start gap-3 rounded-xl border p-4 shadow-(--popover-shadow) duration-200 data-[side=left]:left-4 data-[side=right]:right-4 max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]'
      data-side={side}
      role='status'
    >
      <CircleCheck className='text-success mt-0.5 size-5 shrink-0' />
      <div className='min-w-0 flex-1'>
        <p className='text-sm font-semibold'>Thanks, we got it.</p>
        <p className='text-muted-foreground text-sm'>
          It went to {recipient}, who build this site.
        </p>
        {link ? (
          <a
            href={link.href}
            className='text-primary mt-1 inline-block text-sm font-medium underline-offset-4 hover:underline'
            onClick={onClose}
          >
            {link.label}
          </a>
        ) : null}
      </div>
      <RowActionButton
        type='button'
        label='Close'
        icon={<X />}
        data-autofocus
        onClick={onClose}
      />
    </div>
  )
}
