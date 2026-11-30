import { drawMarks, type Mark } from './annotate'
import type { FeedbackWidgetProps } from './types'

/** The screenshot with its marks, at full size or shrunk for the preview. */
export function compose(
  base: HTMLCanvasElement,
  marks: Mark[],
  pen: string,
  width?: number
) {
  const factor = width ? Math.min(1, width / base.width) : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(base.width * factor)
  canvas.height = Math.round(base.height * factor)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const unit = Math.max(1, base.width / Math.max(1, window.innerWidth))
  // Marks are in the original's pixels: draw at full size, then shrink.
  const full = factor === 1 ? canvas : document.createElement('canvas')
  full.width = base.width
  full.height = base.height
  const fullContext = full.getContext('2d')
  if (!fullContext) return canvas
  drawMarks(fullContext, base, base, marks, { unit, pen })
  if (full !== canvas)
    context.drawImage(full, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** The markup pen: the site's theme colour, else red for the light or dark panel. */
export function penFor(
  theme: FeedbackWidgetProps['theme'],
  colorScheme: FeedbackWidgetProps['colorScheme']
): string {
  if (theme?.pen) return theme.pen
  const dark =
    colorScheme === 'dark' ||
    (colorScheme !== 'light' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  return dark ? '#fb7185' : '#e11d48'
}
