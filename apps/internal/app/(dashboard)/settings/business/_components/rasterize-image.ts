/**
 * Emails, invoice PDFs and the browser tab icon take only PNG or JPEG, so an
 * SVG or WebP upload is drawn to a PNG in the browser before it is saved.
 * It is drawn larger than it ever shows (logos 192px tall, icons 512px), so
 * it stays sharp on high-density screens.
 */

const TARGET = { wide: { height: 192, maxWidth: 1536 }, square: 512 } as const

/** PNG and JPEG are kept as they are. */
export function needsRaster(type: string): boolean {
  return type === 'image/svg+xml' || type === 'image/webp'
}

/** An SVG's own width and height, from its attributes or else its viewBox. */
function svgSize(text: string): { width: number; height: number } | null {
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0]
  if (!tag) return null
  const attr = (name: string) =>
    Number.parseFloat(
      new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)(px)?["']`, 'i').exec(
        tag
      )?.[1] ?? ''
    )
  const width = attr('width')
  const height = attr('height')
  if (width > 0 && height > 0) return { width, height }
  const box = /viewBox\s*=\s*["']([^"']+)["']/i
    .exec(tag)?.[1]
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  if (box && box.length === 4 && box[2] > 0 && box[3] > 0) {
    return { width: box[2], height: box[3] }
  }
  return null
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('unreadable'))
    img.src = src
  })
}

function readAs(file: File, as: 'text' | 'dataUrl'): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('unreadable'))
    if (as === 'text') reader.readAsText(file)
    else reader.readAsDataURL(file)
  })
}

/** Draws the file to a PNG data URL sized for its slot. */
export async function rasterizeToPng(
  file: File,
  shape: 'wide' | 'square',
  scale = 1
): Promise<string> {
  const isSvg = file.type === 'image/svg+xml'
  const own = isSvg ? svgSize(await readAs(file, 'text')) : null
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const natural = own ?? {
      width: img.naturalWidth,
      height: img.naturalHeight,
    }
    if (!natural.width || !natural.height) throw new Error('unreadable')
    const ratio = natural.width / natural.height

    let width: number
    let height: number
    if (shape === 'square') {
      width = height = Math.round(TARGET.square * scale)
    } else {
      height = Math.round(TARGET.wide.height * scale)
      width = Math.round(height * ratio)
      if (width > TARGET.wide.maxWidth * scale) {
        width = Math.round(TARGET.wide.maxWidth * scale)
        height = Math.round(width / ratio)
      }
    }

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, width)
    canvas.height = Math.max(1, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('unreadable')
    // An icon keeps its shape inside the square, centred.
    const fit = Math.min(width / natural.width, height / natural.height)
    const drawWidth = natural.width * fit
    const drawHeight = natural.height * fit
    context.drawImage(
      img,
      (width - drawWidth) / 2,
      (height - drawHeight) / 2,
      drawWidth,
      drawHeight
    )
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Bytes a base64 data URL holds. */
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  return (
    Math.floor((base64.length * 3) / 4) - (base64.match(/=+$/)?.[0].length ?? 0)
  )
}
