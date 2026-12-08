import { useId, useLayoutEffect, useRef } from 'react'

import { Button } from '@placetostand/ui/button'

import { PANEL_SHELL } from './panel-shell'
import type { PanelDrag } from './use-panel-drag'
import { sentIn } from './sent-motion'

/**
 * The thank-you, in the panel's place: the panel settles to its new height
 * while a check draws and the words rise in. It stays until the visitor
 * closes it, so nobody misses it.
 */
export function SentPanel({
  side,
  fromHeight,
  onClose,
  drag,
}: {
  side: 'left' | 'right'
  /** The form's height as the report went, to shrink from. */
  fromHeight: number | null
  onClose: () => void
  /** Where the visitor moved the panel; the thank-you stays there. */
  drag: PanelDrag
}) {
  const id = useId()
  const { attach, onPointerDown: startDrag, style: moved } = drag
  const panelRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (panelRef.current) sentIn(panelRef.current, fromHeight)
    // The Send button that had focus is gone; Close is where it was.
    closeRef.current?.focus({ preventScroll: true })
  }, [fromHeight])

  return (
    <section
      ref={node => {
        panelRef.current = node
        attach(node)
      }}
      role='dialog'
      className={PANEL_SHELL}
      data-side={side}
      data-panel=''
      style={moved}
      aria-labelledby={`${id}-title`}
    >
      <div
        className='flex cursor-grab items-center gap-3 select-none active:cursor-grabbing max-sm:cursor-auto sm:touch-none'
        onPointerDown={startDrag}
      >
        <div
          className='bg-success/15 text-success flex size-10 shrink-0 items-center justify-center rounded-full'
          data-sent-badge
        >
          <svg
            viewBox='0 0 24 24'
            className='size-5'
            fill='none'
            stroke='currentColor'
            strokeWidth={2.5}
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden='true'
          >
            <path d='M5 12.5l4.5 4.5L19 7.5' pathLength={1} data-sent-check />
          </svg>
        </div>
        <h2 id={`${id}-title`} className='text-sm font-semibold' data-sent-text>
          Thanks, we got it.
        </h2>
      </div>

      <div className='flex justify-end' data-sent-text>
        <Button
          ref={closeRef}
          type='button'
          aria-describedby={`${id}-title`}
          onClick={onClose}
        >
          Close
        </Button>
      </div>
    </section>
  )
}
