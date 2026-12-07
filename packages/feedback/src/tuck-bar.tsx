import { useEffect, useRef } from 'react'
import { Camera, LoaderCircle } from 'lucide-react'

import { Button } from '@placetostand/ui/button'

import { MAX_SHOTS } from './state'

/**
 * While the panel is put away: a small bar at the bottom of the screen, so
 * the visitor can click through the page (open a menu, a sheet, the next
 * step) and take the screenshot when it shows what they mean. It sits in the
 * browser's top layer, above the site's own dialogs, and never appears in
 * the screenshot itself. It doesn't take focus: the page is theirs to use.
 */
export function TuckBar({
  count,
  taking,
  onTake,
  onBack,
}: {
  /** Pictures already in the report. */
  count: number
  taking: boolean
  onTake: () => void
  onBack: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = ref.current
    try {
      bar?.showPopover()
    } catch {
      // No popover support: it still shows, fixed above most of the page.
    }
    return () => {
      try {
        bar?.hidePopover()
      } catch {
        // Already gone.
      }
    }
  }, [])

  return (
    <div
      ref={ref}
      popover='manual'
      role='region'
      aria-label='Feedback screenshot'
      className='bg-background text-foreground animate-in fade-in-0 slide-in-from-bottom-2 fixed inset-x-0 top-auto bottom-4 z-[2147483647] mx-auto my-0 flex h-auto w-[min(30rem,calc(100vw-2rem))] items-center gap-3 rounded-xl border p-3 shadow-lg duration-200'
    >
      <div className='bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md'>
        <Camera className='size-4' />
      </div>
      <div className='min-w-0 flex-1'>
        <p className='truncate text-sm font-medium'>Get the page ready</p>
        <p className='text-muted-foreground truncate text-xs'>
          {count
            ? `Then take the screenshot. ${count} of ${MAX_SHOTS} so far.`
            : 'Then take the screenshot.'}
        </p>
      </div>
      <Button
        type='button'
        size='sm'
        variant='ghost'
        disabled={taking}
        onClick={onBack}
      >
        Back
      </Button>
      <Button type='button' size='sm' disabled={taking} onClick={onTake}>
        {taking ? <LoaderCircle className='animate-spin' /> : null}
        {taking ? 'Taking…' : 'Take screenshot'}
      </Button>
    </div>
  )
}
