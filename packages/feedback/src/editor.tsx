import { useEffect, useRef, useState } from 'react'
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'

import { drawMarks, isTiny, type Mark, type Tool } from './annotate'

const TOOLS: { tool: Tool; label: string }[] = [
  { tool: 'box', label: 'Box' },
  { tool: 'arrow', label: 'Arrow' },
  { tool: 'blur', label: 'Blur' },
  { tool: 'note', label: 'Note' },
]

type Draft = Exclude<Mark, { kind: 'note' }>

/**
 * Full-screen markup over the screenshot: drag a box, an arrow or a blur
 * (for anything private), or click to add a note. Done hands back the
 * marks; the original screenshot is kept, so they stay editable.
 */
export function Editor({
  image,
  marks: initialMarks,
  pen,
  onDone,
  onCancel,
}: {
  image: HTMLCanvasElement
  marks: Mark[]
  pen: string
  onDone: (marks: Mark[]) => void
  onCancel: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tool, setTool] = useState<Tool>('box')
  const [marks, setMarks] = useState<Mark[]>(initialMarks)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [noteAt, setNoteAt] = useState<{
    x: number
    y: number
    left: number
    top: number
  } | null>(null)
  const [noteText, setNoteText] = useState('')
  const unit = Math.max(1, image.width / Math.max(1, window.innerWidth))

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const shown = draft ? [...marks, draft] : marks
    drawMarks(context, image, image, shown, { unit, pen })
    if (draft?.kind === 'blur') {
      // Outline the blur while it is drawn, so it can be placed.
      context.save()
      context.setLineDash([8 * unit, 6 * unit])
      context.lineWidth = 2 * unit
      context.strokeStyle = pen
      context.strokeRect(draft.x, draft.y, draft.w, draft.h)
      context.restore()
    }
  }, [draft, image, marks, pen, unit])

  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  // Keys are read on the dialog, not the window: the site never sees them.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement) return
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
    if ((event.metaKey || event.ctrlKey) && event.key === 'z') {
      event.preventDefault()
      setMarks(current => current.slice(0, -1))
    }
  }

  const toImage = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * image.width,
      y: ((event.clientY - rect.top) / rect.height) * image.height,
      left: event.clientX - rect.left,
      top: event.clientY - rect.top,
    }
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const point = toImage(event)
    if (tool === 'note') {
      commitNote()
      setNoteAt(point)
      setNoteText('')
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDraft(
      tool === 'arrow'
        ? { kind: 'arrow', x1: point.x, y1: point.y, x2: point.x, y2: point.y }
        : { kind: tool, x: point.x, y: point.y, w: 0, h: 0 }
    )
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draft) return
    const point = toImage(event)
    setDraft(
      draft.kind === 'arrow'
        ? { ...draft, x2: point.x, y2: point.y }
        : { ...draft, w: point.x - draft.x, h: point.y - draft.y }
    )
  }

  const onPointerUp = () => {
    if (draft && !isTiny(draft, unit)) setMarks(current => [...current, draft])
    setDraft(null)
  }

  function commitNote() {
    if (noteAt && noteText.trim()) {
      setMarks(current => [
        ...current,
        { kind: 'note', x: noteAt.x, y: noteAt.y, text: noteText.trim() },
      ])
    }
    setNoteAt(null)
    setNoteText('')
  }

  return (
    // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-element-interactions -- a dialog closes on Escape
    <div
      ref={dialogRef}
      className='editor'
      role='dialog'
      aria-modal='true'
      aria-label='Mark up the screenshot'
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className='toolbar'>
        {TOOLS.map(item => (
          <button
            key={item.tool}
            type='button'
            className='tool'
            aria-pressed={tool === item.tool}
            onClick={() => {
              commitNote()
              setTool(item.tool)
            }}
          >
            {item.label}
          </button>
        ))}
        <button
          type='button'
          className='tool'
          disabled={marks.length === 0}
          onClick={() => setMarks(current => current.slice(0, -1))}
        >
          Undo
        </button>
        <span className='spacer' />
        <button type='button' className='secondary' onClick={onCancel}>
          Cancel
        </button>
        <button
          type='button'
          className='primary'
          onClick={() => {
            const finalMarks =
              noteAt && noteText.trim()
                ? [
                    ...marks,
                    {
                      kind: 'note' as const,
                      x: noteAt.x,
                      y: noteAt.y,
                      text: noteText.trim(),
                    },
                  ]
                : marks
            onDone(finalMarks)
          }}
        >
          Done
        </button>
      </div>
      <div className='stage'>
        <div className='canvas-wrap'>
          <canvas
            ref={canvasRef}
            width={image.width}
            height={image.height}
            style={{
              maxWidth: 'calc(100vw - 32px)',
              maxHeight: 'calc(100vh - 96px)',
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => setDraft(null)}
          />
          {noteAt ? (
            <input
              className='note-input'
              style={{ left: noteAt.left, top: noteAt.top }}
              // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the note was just placed; typing goes straight in
              autoFocus
              aria-label='Note'
              placeholder='Type a note, then Enter'
              value={noteText}
              maxLength={120}
              onChange={event => setNoteText(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') commitNote()
                if (event.key === 'Escape') {
                  // Drops the note, not the whole markup.
                  event.preventDefault()
                  event.stopPropagation()
                  setNoteAt(null)
                  setNoteText('')
                }
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
