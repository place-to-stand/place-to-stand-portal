import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

import { isTiny, normalizeRect, type Mark, type Tool } from './annotate'
import {
  HANDLE_CURSOR,
  handleAt,
  markAt,
  moveMark,
  resizeMark,
  type Handle,
  type Measure,
  type Point,
} from './marks'
import type { useMarkHistory } from './use-mark-history'

export type Draft = Exclude<Mark, { kind: 'text' }>
/** Where a text mark is being typed; `ratio` is screen pixels per image pixel. */
export type TextAt = {
  x: number
  y: number
  left: number
  top: number
  ratio: number
}
type Drag = {
  index: number
  handle: Handle | null
  start: Point
  original: Mark
  before: Mark[]
}

/** Grab distance, in screen pixels. */
const GRAB = 8

const tidy = (mark: Mark): Mark =>
  mark.kind === 'box' || mark.kind === 'blur' ? normalizeRect(mark) : mark

/**
 * The pointer on the screenshot: grab a mark (or a handle of the selected
 * one) to move or resize it; anywhere else draws with the current tool.
 */
export function useMarkupPointer({
  image,
  unit,
  tool,
  history,
  selected,
  setSelected,
  textAt,
  placeText,
  scale,
  measure,
}: {
  image: { width: number; height: number }
  unit: number
  tool: Tool
  history: ReturnType<typeof useMarkHistory>
  selected: number | null
  setSelected: (index: number | null) => void
  textAt: TextAt | null
  /** Keeps any text being typed and opens a field at the point. */
  placeText: (at: TextAt) => void
  scale: () => number
  measure: Measure
}) {
  const { marks, commit } = history
  const drag = useRef<Drag | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)

  const toImage = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * image.width,
      y: ((event.clientY - rect.top) / rect.height) * image.height,
      left: event.clientX - rect.left,
      top: event.clientY - rect.top,
      ratio: rect.width / image.width,
    }
  }

  /** What is under the pointer: a handle of the selection, or a mark. */
  const grabAt = (p: Point) => {
    const tolerance = GRAB * scale()
    const current = selected === null ? null : marks[selected]
    const handle = current ? handleAt(current, p, tolerance) : null
    if (handle && selected !== null) return { index: selected, handle }
    const index = markAt(marks, p, tolerance, measure)
    return index >= 0 ? { index, handle: null } : null
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    const point = toImage(event)
    const grab = textAt ? null : grabAt(point)
    if (grab) {
      event.currentTarget.setPointerCapture(event.pointerId)
      setSelected(grab.index)
      drag.current = {
        ...grab,
        start: point,
        original: marks[grab.index]!,
        before: marks,
      }
      return
    }
    setSelected(null)
    if (tool === 'text') {
      // The click lands after focus moves; place the field once it has.
      event.preventDefault()
      placeText(point)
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
    const { x, y } = toImage(event)
    const current = drag.current
    if (current) {
      const next = current.handle
        ? resizeMark(current.original, current.handle, { x, y })
        : moveMark(current.original, x - current.start.x, y - current.start.y)
      history.preview(
        current.before.map((mark, i) => (i === current.index ? next : mark))
      )
      return
    }
    if (draft) {
      setDraft(
        draft.kind === 'pen'
          ? { ...draft, points: [...draft.points, { x, y }] }
          : draft.kind === 'arrow'
            ? { ...draft, x2: x, y2: y }
            : { ...draft, w: x - draft.x, h: y - draft.y }
      )
      return
    }
    const grab = textAt ? null : grabAt({ x, y })
    setCursor(grab ? (grab.handle ? HANDLE_CURSOR[grab.handle] : 'move') : null)
  }

  const onPointerUp = () => {
    const current = drag.current
    if (current) {
      drag.current = null
      const moved = marks[current.index]
      if (moved && moved !== current.original) {
        commit(
          marks.map((mark, i) => (i === current.index ? tidy(mark) : mark)),
          current.before
        )
      }
      return
    }
    if (draft && !isTiny(draft, unit)) {
      commit([...marks, tidy(draft)])
      // Shapes stay selected, so they can be nudged into place.
      if (draft.kind !== 'pen') setSelected(marks.length)
    }
    setDraft(null)
  }

  return {
    draft,
    cursor,
    /** True while a mark is dragged or drawn: undo waits until it's let go. */
    busy: () => drag.current !== null || draft !== null,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: () => {
        // An interrupted drag puts the mark back where it was.
        if (drag.current) history.preview(drag.current.before)
        drag.current = null
        setDraft(null)
      },
    },
  }
}
