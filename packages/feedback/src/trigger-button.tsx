import { MessageSquare } from 'lucide-react'

import { Button } from '@placetostand/ui/button'

/** The corner button that opens the widget, when the site has no menu item. */
export function TriggerButton({
  side,
  label,
  onOpen,
}: {
  side: 'left' | 'right'
  label: string
  onOpen: () => void
}) {
  return (
    <Button
      type='button'
      variant='outline'
      className='fixed bottom-4 rounded-full shadow-(--popover-shadow) data-[side=left]:left-4 data-[side=right]:right-4'
      data-side={side}
      onClick={onOpen}
    >
      <MessageSquare />
      {label}
    </Button>
  )
}
