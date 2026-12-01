import { normalizeRect, type Mark } from './annotate'
import { handlesOf, markBounds, type Measure } from './marks'

/**
 * The selected mark's outline and handles, drawn over the marks while
 * editing. Never part of the image that is sent. `scale` is image pixels per
 * screen pixel, so handles stay the same size on screen.
 */
export function drawSelection(
  context: CanvasRenderingContext2D,
  mark: Mark,
  {
    pen,
    scale,
    measure,
  }: { pen: string; unit: number; scale: number; measure: Measure }
) {
  context.save()
  context.lineWidth = 1.5 * scale
  context.strokeStyle = pen
  context.setLineDash([5 * scale, 4 * scale])
  const handles = handlesOf(mark)
  if (mark.kind === 'blur') {
    const { x, y, w, h } = normalizeRect(mark)
    context.strokeRect(x, y, w, h)
  } else if (!handles.length) {
    const pad = 6 * scale
    const { x, y, w, h } = markBounds(mark, measure)
    context.strokeRect(x - pad, y - pad, w + pad * 2, h + pad * 2)
  }
  context.setLineDash([])
  const size = 9 * scale
  for (const handle of handles) {
    context.fillStyle = '#ffffff'
    context.fillRect(handle.x - size / 2, handle.y - size / 2, size, size)
    context.strokeRect(handle.x - size / 2, handle.y - size / 2, size, size)
  }
  context.restore()
}
