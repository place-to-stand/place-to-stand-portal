import type { Shot } from './compose'

/** The longest side a pasted image keeps; bigger ones are scaled down. */
const MAX_SIDE = 4096

/** Image files among pasted or dropped ones (not SVG: it can't be drawn safely). */
export function imageFiles(
  list: FileList | readonly File[] | null | undefined
) {
  return Array.from(list ?? []).filter(
    file => file.type.startsWith('image/') && file.type !== 'image/svg+xml'
  )
}

/**
 * A pasted or dropped image as a picture the editor can mark up. Its marks
 * are drawn at the size they'd be on a screenshot of this window, so a
 * small image doesn't get hairline marks. Null when the browser can't read it.
 */
export async function shotFromFile(file: File): Promise<Shot | null> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return null
  }
  try {
    const factor = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * factor))
    canvas.height = Math.max(1, Math.round(bitmap.height * factor))
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const unit = Math.min(
      4,
      Math.max(1, canvas.width / Math.max(1, window.innerWidth))
    )
    return { canvas, unit }
  } finally {
    bitmap.close()
  }
}

/** Pictures from the files, as many as there is room for. */
export async function shotsFromFiles(
  files: readonly File[],
  room: number
): Promise<Shot[]> {
  const read = await Promise.all(files.slice(0, room).map(shotFromFile))
  return read.filter((shot): shot is Shot => shot !== null)
}
