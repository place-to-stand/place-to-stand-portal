/** The portal takes each image up to 2 MB; stay under it with room to spare. */
const MAX_BYTES = 1_900_000
/**
 * All the images of one report together: the portal's whole request must
 * stay under 4.4 MB (Vercel's cap on a request body), with the text beside.
 */
const REPORT_IMAGE_BYTES = 4_000_000

/** How big each of `count` images may be, so all of them fit in one report. */
export const imageBudget = (count: number) =>
  Math.min(MAX_BYTES, Math.floor(REPORT_IMAGE_BYTES / Math.max(1, count)))
const MAX_WIDTH = 2560

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))

function scaled(source: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  if (factor >= 1) return source
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * factor))
  canvas.height = Math.max(1, Math.round(source.height * factor))
  const context = canvas.getContext('2d')
  if (!context) return source
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

/**
 * The finished picture as a file the portal accepts: PNG when it fits
 * (sharp text), else WebP or JPEG, shrinking until it is under `maxBytes`.
 */
export async function screenshotFile(
  source: HTMLCanvasElement,
  maxBytes = MAX_BYTES
): Promise<File | null> {
  let factor = Math.min(1, MAX_WIDTH / source.width)
  for (let attempt = 0; attempt < 8; attempt++) {
    const canvas = scaled(source, factor)
    for (const [type, quality] of [
      ['image/png', undefined],
      ['image/webp', 0.86],
      ['image/jpeg', 0.82],
    ] as const) {
      const blob = await toBlob(canvas, type, quality)
      // Safari makes a PNG when asked for WebP: check what came back.
      if (blob && blob.type === type && blob.size <= maxBytes) {
        const extension = type.split('/')[1]
        return new File([blob], `screenshot.${extension}`, { type })
      }
    }
    factor *= 0.75
  }
  return null
}
