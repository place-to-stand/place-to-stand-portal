import { normalizeRect, type Mark } from './annotate'

/** Moving and resizing marks that are already drawn, in image pixels. */

export type Point = { x: number; y: number }
export type Bounds = { x: number; y: number; w: number; h: number }
export type Handle = 'nw' | 'ne' | 'sw' | 'se' | 'start' | 'end'
/** The width of a text mark's label, for hit testing. */
export type Measure = (mark: Extract<Mark, { kind: 'text' }>) => Bounds

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t =
    length === 0
      ? 0
      : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

const inside = (p: Point, r: Bounds, pad: number) =>
  p.x >= r.x - pad &&
  p.x <= r.x + r.w + pad &&
  p.y >= r.y - pad &&
  p.y <= r.y + r.h + pad

/** The rectangle a mark covers. */
export function markBounds(mark: Mark, measure: Measure): Bounds {
  if (mark.kind === 'box' || mark.kind === 'blur') {
    const { x, y, w, h } = normalizeRect(mark)
    return { x, y, w, h }
  }
  if (mark.kind === 'text') return measure(mark)
  const points =
    mark.kind === 'arrow'
      ? [
          { x: mark.x1, y: mark.y1 },
          { x: mark.x2, y: mark.y2 },
        ]
      : mark.points
  const xs = points.map(point => point.x)
  const ys = points.map(point => point.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** True when `p` is on the mark, within `tolerance`. */
export function isOnMark(
  mark: Mark,
  p: Point,
  tolerance: number,
  measure: Measure
): boolean {
  if (mark.kind === 'blur' || mark.kind === 'text') {
    return inside(p, markBounds(mark, measure), tolerance)
  }
  if (mark.kind === 'box') {
    // Its outline, so a click inside a box can start a new mark there.
    const rect = markBounds(mark, measure)
    const small = rect.w < tolerance * 3 || rect.h < tolerance * 3
    return (
      inside(p, rect, tolerance) &&
      (small ||
        !inside(
          p,
          {
            x: rect.x + tolerance,
            y: rect.y + tolerance,
            w: rect.w - tolerance * 2,
            h: rect.h - tolerance * 2,
          },
          0
        ))
    )
  }
  if (mark.kind === 'arrow') {
    return (
      distanceToSegment(
        p,
        { x: mark.x1, y: mark.y1 },
        { x: mark.x2, y: mark.y2 }
      ) <= tolerance
    )
  }
  const { points } = mark
  if (points.length === 1)
    return Math.hypot(p.x - points[0]!.x, p.y - points[0]!.y) <= tolerance
  for (let i = 1; i < points.length; i++) {
    if (distanceToSegment(p, points[i - 1]!, points[i]!) <= tolerance)
      return true
  }
  return false
}

/** The topmost mark under `p`, or -1. */
export function markAt(
  marks: readonly Mark[],
  p: Point,
  tolerance: number,
  measure: Measure
): number {
  for (let i = marks.length - 1; i >= 0; i--) {
    if (isOnMark(marks[i]!, p, tolerance, measure)) return i
  }
  return -1
}

/** Where a mark can be grabbed to resize it. */
export function handlesOf(
  mark: Mark
): { handle: Handle; x: number; y: number }[] {
  if (mark.kind === 'arrow') {
    return [
      { handle: 'start', x: mark.x1, y: mark.y1 },
      { handle: 'end', x: mark.x2, y: mark.y2 },
    ]
  }
  if (mark.kind !== 'box' && mark.kind !== 'blur') return []
  const { x, y, w, h } = normalizeRect(mark)
  return [
    { handle: 'nw', x, y },
    { handle: 'ne', x: x + w, y },
    { handle: 'sw', x, y: y + h },
    { handle: 'se', x: x + w, y: y + h },
  ]
}

export function handleAt(
  mark: Mark,
  p: Point,
  tolerance: number
): Handle | null {
  const hit = handlesOf(mark).find(
    item => Math.hypot(p.x - item.x, p.y - item.y) <= tolerance
  )
  return hit?.handle ?? null
}

export function moveMark(mark: Mark, dx: number, dy: number): Mark {
  if (mark.kind === 'arrow') {
    return {
      ...mark,
      x1: mark.x1 + dx,
      y1: mark.y1 + dy,
      x2: mark.x2 + dx,
      y2: mark.y2 + dy,
    }
  }
  if (mark.kind === 'pen') {
    return {
      ...mark,
      points: mark.points.map(point => ({ x: point.x + dx, y: point.y + dy })),
    }
  }
  return { ...mark, x: mark.x + dx, y: mark.y + dy }
}

/**
 * The mark with one handle dragged to `p`. Boxes keep the opposite corner
 * fixed and may turn inside out while dragged; `normalizeRect` tidies them.
 */
export function resizeMark(mark: Mark, handle: Handle, p: Point): Mark {
  if (mark.kind === 'arrow') {
    return handle === 'start'
      ? { ...mark, x1: p.x, y1: p.y }
      : { ...mark, x2: p.x, y2: p.y }
  }
  if (mark.kind !== 'box' && mark.kind !== 'blur') return mark
  const { x, y, w, h } = normalizeRect(mark)
  const fixed = {
    x: handle === 'nw' || handle === 'sw' ? x + w : x,
    y: handle === 'nw' || handle === 'ne' ? y + h : y,
  }
  return { ...mark, x: fixed.x, y: fixed.y, w: p.x - fixed.x, h: p.y - fixed.y }
}

export const HANDLE_CURSOR: Record<Handle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  start: 'grab',
  end: 'grab',
}
