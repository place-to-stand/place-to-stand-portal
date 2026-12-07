import { compose } from './compose'
import { imageBudget, screenshotFile } from './encode'
import type { ShotItem } from './state'

export type ReportImage = { file: File; source: ShotItem['source'] }

/**
 * Each screenshot with its marks drawn in, sized so all of them fit in one
 * request. Null when one can't be made small enough.
 */
export async function reportImages(
  shots: readonly ShotItem[],
  pen: string
): Promise<ReportImage[] | null> {
  const budget = imageBudget(shots.length)
  const images: ReportImage[] = []
  for (const item of shots) {
    let file: File | null = null
    try {
      file = await screenshotFile(compose(item.shot, item.marks, pen), budget)
    } catch {
      file = null
    }
    if (!file) return null
    images.push({ file, source: item.source })
  }
  return images
}
