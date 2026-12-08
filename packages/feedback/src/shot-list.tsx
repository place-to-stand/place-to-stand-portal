import { Camera, LoaderCircle, Monitor, Pencil, Trash2 } from 'lucide-react'

import { useCallback, useRef, useState } from 'react'

import { Button } from '@placetostand/ui/button'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'
import { RowActionButton } from '@placetostand/ui/row-action-button'

import { MAX_SHOTS, type ShotItem } from './state'
import { usePreviewUrl } from './use-preview-url'

/**
 * The picture's own shape, at least 4:3: a wide page shows whole at the
 * panel's width (as the editor's zoom expects), a phone's tall one its top.
 */
/** The list's thumbnails by key, so the editor can grow out of the one it marks up. */
export function useThumbs() {
  const thumbs = useRef(new Map<number, HTMLButtonElement>())
  const ref = useCallback((key: number, element: HTMLButtonElement | null) => {
    if (element) thumbs.current.set(key, element)
    else thumbs.current.delete(key)
  }, [])
  const rectOf = useCallback(
    (key: number) => thumbs.current.get(key)?.getBoundingClientRect() ?? null,
    []
  )
  return { ref, rectOf }
}

export const previewAspect = (width: number, height: number) =>
  Math.max(4 / 3, width / Math.max(1, height))

/** One picture: full width and big alone, two to a row when there are more. */
const boxClass = (single: boolean) =>
  `relative w-full overflow-hidden rounded-md border ${
    single
      ? 'max-h-[28dvh] [@media(max-height:720px)]:max-h-[22dvh]'
      : 'max-h-[16dvh]'
  }`

/** Where a picture will be, the same size, while it is being made. */
function Placeholder({ aspect, single }: { aspect: number; single: boolean }) {
  return (
    <div className='flex flex-col gap-1.5'>
      <div
        className={`${boxClass(single)} bg-muted flex animate-pulse items-center justify-center`}
        style={{ aspectRatio: aspect }}
      >
        <LoaderCircle className='text-muted-foreground size-5 animate-spin' />
      </div>
      <p className='text-muted-foreground truncate text-xs'>
        Taking a screenshot…
      </p>
    </div>
  )
}

function Thumb({
  item,
  number,
  single,
  pen,
  disabled,
  thumbRef,
  onMarkup,
  onRemove,
}: {
  item: ShotItem
  number: number
  single: boolean
  pen: string
  disabled: boolean
  thumbRef: (element: HTMLButtonElement | null) => void
  onMarkup: () => void
  onRemove: () => void
}) {
  const preview = usePreviewUrl(item.shot, item.marks, pen)
  const { width, height } = item.shot.canvas
  const name = item.source === 'upload' ? 'Image' : 'Screenshot'
  const label = single ? name : `${name} ${number}`
  return (
    <div className='flex min-w-0 flex-col gap-1.5'>
      {preview ? (
        // Big enough to read without opening it; the editor grows out of it.
        <button
          ref={thumbRef}
          type='button'
          className={`${boxClass(single)} focus-visible:border-ring focus-visible:ring-ring/50 cursor-pointer outline-none focus-visible:ring-[3px]`}
          style={{ aspectRatio: previewAspect(width, height) }}
          aria-label={`Mark up ${label.toLowerCase()}`}
          disabled={disabled}
          onClick={onMarkup}
        >
          <img
            src={preview}
            alt=''
            className='size-full object-cover object-top'
          />
        </button>
      ) : (
        <div
          className={`${boxClass(single)} bg-muted animate-pulse`}
          style={{ aspectRatio: previewAspect(width, height) }}
        />
      )}
      <div className='flex items-center gap-1'>
        <p className='text-muted-foreground min-w-0 flex-1 truncate text-xs'>
          {item.marks.length ? `${label}, marked up` : label}
        </p>
        <RowActionButton
          type='button'
          label={`Mark up ${label.toLowerCase()}`}
          icon={<Pencil />}
          disabled={disabled}
          onClick={onMarkup}
        />
        <RowActionButton
          type='button'
          label={`Remove ${label.toLowerCase()}`}
          icon={<Trash2 />}
          disabled={disabled}
          onClick={onRemove}
        />
      </div>
    </div>
  )
}

/**
 * The report's pictures: each can be marked up or removed, and more can be
 * added, by screenshot (the panel steps aside while the visitor gets the
 * page ready) or by pasting or dropping an image into the panel.
 */
export function ShotList({
  shots,
  pen,
  capturing,
  captureFailed,
  canCaptureScreen,
  disabled,
  thumbRef,
  onMarkup,
  onRemove,
  onAdd,
  onCaptureScreen,
}: {
  shots: readonly ShotItem[]
  pen: string
  /** A screenshot is being taken for the list right now. */
  capturing: boolean
  captureFailed: boolean
  canCaptureScreen: boolean
  disabled: boolean
  thumbRef: (key: number, element: HTMLButtonElement | null) => void
  onMarkup: (key: number) => void
  onRemove: (key: number) => void
  onAdd: () => void
  onCaptureScreen: () => void
}) {
  // Removing can't be undone, so it asks first.
  const [removing, setRemoving] = useState<ShotItem | null>(null)
  const removingName = removing?.source === 'upload' ? 'image' : 'screenshot'
  const count = shots.length + (capturing ? 1 : 0)
  const single = count === 1
  const full = count >= MAX_SHOTS

  return (
    <div className='flex flex-col gap-2.5'>
      {count > 0 ? (
        <div className={single ? 'flex flex-col' : 'grid grid-cols-2 gap-2.5'}>
          {shots.map((item, index) => (
            <Thumb
              key={item.key}
              item={item}
              number={index + 1}
              single={single}
              pen={pen}
              disabled={disabled}
              thumbRef={element => thumbRef(item.key, element)}
              onMarkup={() => onMarkup(item.key)}
              onRemove={() => setRemoving(item)}
            />
          ))}
          {capturing ? (
            <Placeholder
              single={single}
              aspect={previewAspect(window.innerWidth, window.innerHeight)}
            />
          ) : null}
        </div>
      ) : null}

      {captureFailed ? (
        <div className='flex items-center gap-3'>
          <p className='text-muted-foreground min-w-0 flex-1 text-xs'>
            {canCaptureScreen
              ? 'This page can’t be captured directly. Share your screen to take one instead.'
              : 'This page can’t be captured.'}
          </p>
          {canCaptureScreen && !full ? (
            <Button
              type='button'
              size='xs'
              variant='outline'
              disabled={disabled}
              onClick={onCaptureScreen}
            >
              <Monitor />
              Capture screen
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className='flex items-center gap-3'>
        <Button
          type='button'
          size='xs'
          variant='outline'
          disabled={disabled || full || capturing}
          onClick={onAdd}
        >
          <Camera />
          Add screenshot
        </Button>
        <p className='text-muted-foreground min-w-0 flex-1 truncate text-xs'>
          {full
            ? `${MAX_SHOTS} images at most.`
            : count
              ? 'Or paste or drop an image. Sent only with your report.'
              : 'Or paste or drop an image.'}
        </p>
      </div>

      <ConfirmDialog
        open={removing !== null}
        title={`Remove this ${removingName}?`}
        description={
          removing?.marks.length
            ? `The ${removingName} and your marks on it can’t be brought back.`
            : `The ${removingName} can’t be brought back.`
        }
        cancelLabel='Keep it'
        confirmLabel='Remove'
        confirmVariant='destructive'
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) onRemove(removing.key)
          setRemoving(null)
        }}
      />
    </div>
  )
}
