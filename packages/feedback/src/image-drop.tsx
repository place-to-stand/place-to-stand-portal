import { useEffect, useState, type DragEvent } from 'react'
import { ImagePlus } from 'lucide-react'

import { imageFiles } from './image-input'
import { MAX_SHOTS } from './state'

type Drag = 'images' | 'other' | 'full'

const isImageType = (type: string) =>
  type.startsWith('image/') && type !== 'image/svg+xml'

/** What's being dragged, as far as the browser says before the drop. */
function dragKind(event: DragEvent, full: boolean): Drag {
  const items = Array.from(event.dataTransfer.items ?? [])
  const files = items.filter(item => item.kind === 'file')
  // Some browsers hide the types until the drop: assume images then.
  const known = files.filter(item => item.type !== '')
  if (known.length && !known.some(item => isImageType(item.type))) {
    return 'other'
  }
  return full ? 'full' : 'images'
}

/**
 * Files dragged over the panel: the whole panel becomes the drop zone, and
 * anything it can't take says so instead of the browser opening the file in
 * the tab. Pasting files that aren't images says so too.
 */
export function useImageDrop({
  shotCount,
  locked,
  onAddImages,
}: {
  shotCount: number
  locked: boolean
  onAddImages: (files: File[]) => void
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const [frame, setFrame] = useState({ top: 0, height: 0 })
  const [error, setError] = useState<string | null>(null)
  const full = shotCount >= MAX_SHOTS

  // The note goes after a while, or with the next picture added.
  useEffect(() => {
    if (!error) return
    const id = setTimeout(() => setError(null), 6000)
    return () => clearTimeout(id)
  }, [error])

  // A file that misses the panel would make the browser open it in place of
  // the page. While the panel is open, a drop no one on the page takes is
  // ignored instead.
  useEffect(() => {
    const ignore = (event: globalThis.DragEvent) => {
      if (
        !event.defaultPrevented &&
        event.dataTransfer?.types.includes('Files') &&
        // A file box on the page takes drops without saying so.
        !event
          .composedPath()
          .some(
            node => node instanceof HTMLInputElement && node.type === 'file'
          )
      ) {
        event.preventDefault()
        if (event.dataTransfer && event.type === 'dragover') {
          event.dataTransfer.dropEffect = 'none'
        }
      }
    }
    window.addEventListener('dragover', ignore)
    window.addEventListener('drop', ignore)
    return () => {
      window.removeEventListener('dragover', ignore)
      window.removeEventListener('drop', ignore)
    }
  }, [])

  const take = (files: FileList | null) => {
    const all = Array.from(files ?? [])
    const images = imageFiles(all)
    if (!all.length) return false
    if (!images.length) {
      setError('Only images can be added: PNG, JPEG, WebP or GIF.')
      return true
    }
    if (full) {
      setError(`${MAX_SHOTS} images at most.`)
      return true
    }
    setError(
      images.length < all.length
        ? 'Only the images were added; the other files were left out.'
        : images.length > MAX_SHOTS - shotCount
          ? `${MAX_SHOTS} images at most: the rest were left out.`
          : null
    )
    onAddImages(images)
    return true
  }

  const handlers = {
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!event.dataTransfer.types.includes('Files')) return
      // Always ours once it's over the panel: never the browser's to open.
      event.preventDefault()
      const kind = locked ? 'other' : dragKind(event, full)
      event.dataTransfer.dropEffect = kind === 'images' ? 'copy' : 'none'
      // The zone covers what's on screen of the panel, wherever it's
      // scrolled to (the panel can't scroll while a drag is over it).
      const panel = event.currentTarget
      if (
        panel.scrollTop !== frame.top ||
        panel.clientHeight !== frame.height
      ) {
        setFrame({ top: panel.scrollTop, height: panel.clientHeight })
      }
      if (drag === null) setError(null)
      if (kind !== drag) setDrag(kind)
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      const panel = event.currentTarget
      if (panel.contains(event.relatedTarget as Node | null)) return
      // Safari leaves out where the drag went: go by where it is instead.
      if (event.relatedTarget === null && (event.clientX || event.clientY)) {
        const box = panel.getBoundingClientRect()
        const { clientX: x, clientY: y } = event
        if (x > box.left && x < box.right && y > box.top && y < box.bottom) {
          return
        }
      }
      setDrag(null)
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      setDrag(null)
      if (!locked) take(event.dataTransfer.files)
    },
  }

  return {
    handlers,
    /**
     * Pasted into the message: true when it was files, handled here. Text
     * pasted alongside files (from a document) stays a text paste.
     */
    paste: (data: DataTransfer) => {
      if (locked || !data.files.length) return false
      // Copies from a document or spreadsheet carry a picture of the text
      // too: those paste as text. (A file copied from a folder carries its
      // name as text, but no HTML.)
      if (
        data.types.includes('text/html') &&
        data.types.includes('text/plain')
      ) {
        return false
      }
      return take(data.files)
    },
    dragging: drag !== null,
    overlay: drag ? <DropOverlay drag={drag} frame={frame} /> : null,
    error,
  }
}

function DropOverlay({
  drag,
  frame,
}: {
  drag: Drag
  frame: { top: number; height: number }
}) {
  const refuse = drag !== 'images'
  return (
    <div
      className='bg-popover/95 pointer-events-none absolute inset-x-0 z-10 flex p-2'
      style={{ top: frame.top, height: frame.height }}
      aria-hidden='true'
    >
      <div
        className={`flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed text-sm ${refuse ? 'border-destructive/60 text-destructive' : 'border-ring text-foreground'}`}
      >
        <ImagePlus className='size-6' />
        {drag === 'other'
          ? 'Only images can be added'
          : drag === 'full'
            ? `${MAX_SHOTS} images at most`
            : 'Drop to add images'}
      </div>
    </div>
  )
}
