import { drawMarks, type Mark } from './annotate'

/** A screenshot and its scale: image pixels per CSS pixel when taken. */
export type Shot = { canvas: HTMLCanvasElement; unit: number }

/** The screenshot with its marks, at full size or shrunk to `width`. */
export function compose(
  shot: Shot,
  marks: readonly Mark[],
  pen: string,
  width?: number
): HTMLCanvasElement {
  const { canvas: base, unit } = shot
  const factor = width ? Math.min(1, width / base.width) : 1
  // Marks are in the original's pixels: draw at full size, then shrink.
  const full = document.createElement('canvas')
  full.width = base.width
  full.height = base.height
  const fullContext = full.getContext('2d')
  if (!fullContext) return full
  drawMarks(fullContext, base, base, marks, { unit, pen })
  if (factor === 1) return full
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(base.width * factor)
  canvas.height = Math.round(base.height * factor)
  canvas.getContext('2d')?.drawImage(full, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** The markup pen: the site's own, else a red that reads on light or dark. */
export function penFor(pen: string | undefined, dark: boolean): string {
  return pen ?? (dark ? '#fb7185' : '#e11d48')
}
