import { useState } from 'react'

import { PopupContainerProvider } from '@placetostand/ui/popup-container'
import { TooltipProvider } from '@placetostand/ui/tooltip'

import type { Mark } from './annotate'
import { Editor } from './editor'
import { Layer } from './layer'
import type { ShotItem } from './state'

/**
 * The markup editor over the whole screen. It alone is modal, with its own
 * home for tooltips, so they show above it rather than under the panel.
 */
export function EditorLayer({
  item,
  pen,
  origin,
  onClosing,
  onDone,
  onCancel,
}: {
  item: ShotItem
  pen: string
  origin: () => DOMRect | null
  onClosing: () => void
  onDone: (marks: Mark[]) => void
  onCancel: () => void
}) {
  const [popupRoot, setPopupRoot] = useState<HTMLElement | null>(null)
  return (
    <Layer onDismissed={onCancel}>
      {popupRoot ? (
        <TooltipProvider>
          <PopupContainerProvider container={popupRoot}>
            <Editor
              key={item.key}
              shot={item.shot}
              marks={item.marks}
              pen={pen}
              origin={origin}
              onClosing={onClosing}
              onDone={onDone}
              onCancel={onCancel}
            />
          </PopupContainerProvider>
        </TooltipProvider>
      ) : null}
      <div ref={setPopupRoot} />
    </Layer>
  )
}
