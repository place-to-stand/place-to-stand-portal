import { useEffect, useRef, useState } from 'react'
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react'
import {
  EyeOff,
  MoveUpRight,
  Pen,
  Redo2,
  Square,
  Type,
  Undo2,
} from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { Kbd } from '@placetostand/ui/kbd'
import { RowActionButton } from '@placetostand/ui/row-action-button'

import { drawMarks, isTiny, type Mark, type Tool } from './annotate'
import type { Shot } from './compose'

const TOOLS: { tool: Tool; label: string; key: string; icon: ReactNode }[] = [
  { tool: 'pen', label: 'Draw', key: 'P', icon: <Pen /> },
  { tool: 'arrow', label: 'Arrow', key: 'A', icon: <MoveUpRight /> },
  { tool: 'box', label: 'Box', key: 'B', icon: <Square /> },
  { tool: 'text', label: 'Text', key: 'T', icon: <Type /> },
  { tool: 'blur', label: 'Hide something private', key: 'H', icon: <EyeOff /> },
]

type Draft = Exclude<Mark, { kind: 'text' }>
type TextAt = { x: number; y: number; left: number; top: number }

const isMac = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/**
 * Full-screen markup over the screenshot. Draw, point, box, type or hide;
 * Done hands back the marks. The original screenshot is kept, so marks stay
 * editable until the report is sent.
 */
export function Editor({
  shot,
  marks: initialMarks,
  pen,
  onDone,
  onCancel,
}: {
  shot: Shot
  marks: Mark[]
  pen: string
  onDone: (marks: Mark[]) => void
  onCancel: () => void
}) {
  const { canvas: image, unit } = shot
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [tool, setTool] = useState<Tool>('pen')
  const [marks, setMarks] = useState<Mark[]>(initialMarks)
  const [undone, setUndone] = useState<Mark[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [textAt, setTextAt] = useState<TextAt | null>(null)
  const [text, setText] = useState('')
  const mod = isMac() ? '⌘' : 'Ctrl'

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    drawMarks(context, image, image, draft ? [...marks, draft] : marks, {
      unit,
      pen,
    })
    if (draft?.kind === 'blur') {
      // Outline the hidden area while it is drawn, so it can be placed.
      context.save()
      context.setLineDash([8 * unit, 6 * unit])
      context.lineWidth = 2 * unit
      context.strokeStyle = pen
      context.strokeRect(draft.x, draft.y, draft.w, draft.h)
      context.restore()
    }
  }, [draft, image, marks, pen, unit])

  useEffect(() => {
    rootRef.current?.focus()
  }, [])

  const add = (mark: Mark) => {
    setMarks(current => [...current, mark])
    setUndone([])
  }
  const undo = () => {
    const last = marks.at(-1)
    if (!last) return
    setMarks(marks.slice(0, -1))
    setUndone([...undone, last])
  }
  const redo = () => {
    const last = undone.at(-1)
    if (!last) return
    setUndone(undone.slice(0, -1))
    setMarks([...marks, last])
  }

  /** The marks with any text still being typed. */
  const withText = () =>
    textAt && text.trim()
      ? [
          ...marks,
          {
            kind: 'text' as const,
            x: textAt.x,
            y: textAt.y,
            text: text.trim(),
          },
        ]
      : marks

  const commitText = () => {
    if (textAt && text.trim()) {
      add({ kind: 'text', x: textAt.x, y: textAt.y, text: text.trim() })
    }
    setTextAt(null)
    setText('')
  }

  const pick = (next: Tool) => {
    commitText()
    setTool(next)
  }

  // Keys are read here, not on the window: the site never sees them.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement) return
    const key = event.key.toLowerCase()
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      onDone(withText())
    } else if ((event.metaKey || event.ctrlKey) && key === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (!event.metaKey && !event.ctrlKey && !event.altKey) {
      const match = TOOLS.find(item => item.key.toLowerCase() === key)
      if (match) {
        event.preventDefault()
        pick(match.tool)
      }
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
    if (tool === 'text') {
      // The click lands after focus moves; place the field once it has.
      event.preventDefault()
      commitText()
      setTextAt(point)
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    const at = { x: point.x, y: point.y }
    setDraft(
      tool === 'pen'
        ? { kind: 'pen', points: [at] }
        : tool === 'arrow'
          ? { kind: 'arrow', x1: at.x, y1: at.y, x2: at.x, y2: at.y }
          : { kind: tool, x: at.x, y: at.y, w: 0, h: 0 }
    )
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draft) return
    const { x, y } = toImage(event)
    setDraft(
      draft.kind === 'pen'
        ? { ...draft, points: [...draft.points, { x, y }] }
        : draft.kind === 'arrow'
          ? { ...draft, x2: x, y2: y }
          : { ...draft, w: x - draft.x, h: y - draft.y }
    )
  }

  const onPointerUp = () => {
    if (draft && !isTiny(draft, unit)) add(draft)
    setDraft(null)
  }

  return (
    // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-element-interactions -- the markup's own shortcuts, read here so the site never sees them
    <div
      ref={rootRef}
      className='animate-in fade-in-0 fixed inset-0 flex flex-col items-center gap-4 bg-black/95 p-4 backdrop-blur-md duration-150 outline-none'
      role='dialog'
      aria-modal='true'
      aria-label='Mark up the screenshot'
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div
        role='toolbar'
        aria-label='Markup tools'
        className='bg-popover text-popover-foreground flex max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-xl border p-1 shadow-(--popover-shadow)'
      >
        {TOOLS.map(item => (
          <RowActionButton
            key={item.tool}
            type='button'
            size='icon'
            label={item.label}
            shortcut={<Kbd>{item.key}</Kbd>}
            icon={item.icon}
            aria-pressed={tool === item.tool}
            className='aria-pressed:bg-accent aria-pressed:text-accent-foreground'
            onClick={() => pick(item.tool)}
          />
        ))}
        <span className='bg-border mx-1 h-5 w-px shrink-0' aria-hidden='true' />
        <RowActionButton
          type='button'
          size='icon'
          label='Undo'
          shortcut={<Kbd>{`${mod} Z`}</Kbd>}
          icon={<Undo2 />}
          disabled={marks.length === 0}
          onClick={undo}
        />
        <RowActionButton
          type='button'
          size='icon'
          label='Redo'
          shortcut={<Kbd>{`${mod} ⇧ Z`}</Kbd>}
          icon={<Redo2 />}
          disabled={undone.length === 0}
          onClick={redo}
        />
        <span className='bg-border mx-1 h-5 w-px shrink-0' aria-hidden='true' />
        <Button type='button' variant='ghost' onClick={onCancel}>
          Cancel
        </Button>
        <Button type='button' onClick={() => onDone(withText())}>
          Done
        </Button>
      </div>

      <div className='relative flex min-h-0 w-full flex-1 items-center justify-center'>
        <div className='relative'>
          <canvas
            ref={canvasRef}
            width={image.width}
            height={image.height}
            className='block rounded-md shadow-2xl ring-1 ring-white/10 data-[tool=text]:cursor-text'
            data-tool={tool}
            style={{
              maxWidth: 'calc(100vw - 32px)',
              maxHeight: 'calc(100dvh - 104px)',
              cursor: tool === 'text' ? undefined : 'crosshair',
              touchAction: 'none',
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => setDraft(null)}
          />
          {textAt ? (
            <input
              className='bg-popover text-popover-foreground focus-visible:ring-ring/50 absolute w-56 -translate-y-1/2 rounded-md border px-2 py-1 text-sm shadow-md outline-none focus-visible:ring-[3px]'
              style={{ left: textAt.left, top: textAt.top }}
              // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the text was just placed; typing goes straight in
              autoFocus
              aria-label='Text'
              placeholder='Type, then press Enter'
              value={text}
              maxLength={120}
              onChange={event => setText(event.target.value)}
              onBlur={commitText}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  commitText()
                  rootRef.current?.focus()
                }
                if (event.key === 'Escape') {
                  // Drops the text, not the whole markup.
                  event.preventDefault()
                  event.stopPropagation()
                  setTextAt(null)
                  setText('')
                  rootRef.current?.focus()
                }
              }}
            />
          ) : null}
        </div>
        {marks.length === 0 && !draft && !textAt ? (
          <p className='pointer-events-none absolute bottom-2 rounded-full bg-black/70 px-3 py-1 text-sm text-white'>
            Draw on the screenshot to point things out.
          </p>
        ) : null}
      </div>
    </div>
  )
}
