/** Marks drawn on the screenshot, in the image's own pixels. */
export type Mark =
  | { kind: 'box'; x: number; y: number; w: number; h: number }
  | { kind: 'blur'; x: number; y: number; w: number; h: number }
  | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'pen'; points: readonly { x: number; y: number }[] }
  | { kind: 'text'; x: number; y: number; text: string }

export type Tool = Mark['kind']

/** A box or blur with its corners in order, whichever way it was dragged. */
export function normalizeRect<
  T extends { x: number; y: number; w: number; h: number },
>(rect: T): T {
  return {
    ...rect,
    x: rect.w < 0 ? rect.x + rect.w : rect.x,
    y: rect.h < 0 ? rect.y + rect.h : rect.y,
    w: Math.abs(rect.w),
    h: Math.abs(rect.h),
  }
}

/** Too small to be meant: a click, not a drag. */
export function isTiny(mark: Mark, unit: number): boolean {
  if (mark.kind === 'text') return mark.text.trim().length === 0
  if (mark.kind === 'pen') {
    let length = 0
    for (let i = 1; i < mark.points.length; i++) {
      const a = mark.points[i - 1]!
      const b = mark.points[i]!
      length += Math.hypot(b.x - a.x, b.y - a.y)
    }
    return length < 6 * unit
  }
  if (mark.kind === 'arrow') {
    return Math.hypot(mark.x2 - mark.x1, mark.y2 - mark.y1) < 6 * unit
  }
  return Math.abs(mark.w) < 4 * unit || Math.abs(mark.h) < 4 * unit
}

function pixelate(
  context: CanvasRenderingContext2D,
  image: CanvasImageSource,
  { x, y, w, h }: { x: number; y: number; w: number; h: number },
  unit: number
) {
  if (w < 1 || h < 1) return
  const cell = Math.max(8, Math.round(12 * unit))
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.ceil(w / cell))
  small.height = Math.max(1, Math.ceil(h / cell))
  const smallContext = small.getContext('2d')
  if (!smallContext) return
  smallContext.drawImage(image, x, y, w, h, 0, 0, small.width, small.height)
  context.save()
  context.imageSmoothingEnabled = false
  context.drawImage(small, 0, 0, small.width, small.height, x, y, w, h)
  context.restore()
}

function arrow(
  context: CanvasRenderingContext2D,
  { x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number },
  unit: number
) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const head = 18 * unit
  context.beginPath()
  context.moveTo(x1, y1)
  context.lineTo(
    x2 - Math.cos(angle) * head * 0.6,
    y2 - Math.sin(angle) * head * 0.6
  )
  context.stroke()
  context.beginPath()
  context.moveTo(x2, y2)
  context.lineTo(
    x2 - head * Math.cos(angle - Math.PI / 7),
    y2 - head * Math.sin(angle - Math.PI / 7)
  )
  context.lineTo(
    x2 - head * Math.cos(angle + Math.PI / 7),
    y2 - head * Math.sin(angle + Math.PI / 7)
  )
  context.closePath()
  context.fill()
}

const labelFont = (unit: number) =>
  `600 ${15 * unit}px ui-sans-serif, system-ui, sans-serif`

/** The size of a text mark's label, in image pixels. */
export function labelSize(
  context: CanvasRenderingContext2D,
  text: string,
  unit: number
): { width: number; height: number } {
  context.font = labelFont(unit)
  const pad = 7 * unit
  return {
    width: context.measureText(text).width + pad * 2,
    height: 15 * unit + pad * 2,
  }
}

function label(
  context: CanvasRenderingContext2D,
  { x, y, text }: { x: number; y: number; text: string },
  unit: number,
  pen: string
) {
  const pad = 7 * unit
  const { width, height } = labelSize(context, text, unit)
  context.textBaseline = 'top'
  context.fillStyle = pen
  context.beginPath()
  context.roundRect(x, y, width, height, 6 * unit)
  context.fill()
  context.fillStyle = '#ffffff'
  context.fillText(text, x + pad, y + pad)
}

/** A freehand line, smoothed through the midpoints of its samples. */
function stroke(
  context: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[]
) {
  const [first] = points
  if (!first) return
  context.beginPath()
  context.moveTo(first.x, first.y)
  for (let i = 1; i < points.length - 1; i++) {
    const point = points[i]!
    const next = points[i + 1]!
    context.quadraticCurveTo(
      point.x,
      point.y,
      (point.x + next.x) / 2,
      (point.y + next.y) / 2
    )
  }
  const last = points.at(-1)!
  context.lineTo(last.x, last.y)
  context.stroke()
}

/**
 * Draws the screenshot and its marks. Blurs go first, from the original
 * pixels, so a mark over a hidden area stays sharp. `unit` scales
 * lines and text with the image (2 on a retina capture).
 */
export function drawMarks(
  context: CanvasRenderingContext2D,
  image: CanvasImageSource,
  size: { width: number; height: number },
  marks: readonly Mark[],
  { unit, pen }: { unit: number; pen: string }
) {
  context.clearRect(0, 0, size.width, size.height)
  context.drawImage(image, 0, 0, size.width, size.height)
  for (const mark of marks) {
    if (mark.kind === 'blur')
      pixelate(context, image, normalizeRect(mark), unit)
  }
  context.strokeStyle = pen
  context.fillStyle = pen
  context.lineWidth = 4 * unit
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (const mark of marks) {
    if (mark.kind === 'box') {
      const { x, y, w, h } = normalizeRect(mark)
      context.strokeRect(x, y, w, h)
    } else if (mark.kind === 'arrow') {
      arrow(context, mark, unit)
    } else if (mark.kind === 'pen') {
      stroke(context, mark.points)
    } else if (mark.kind === 'text') {
      label(context, mark, unit, pen)
      context.fillStyle = pen
    }
  }
}
