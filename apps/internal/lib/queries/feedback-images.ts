import 'server-only'

import { and, eq } from 'drizzle-orm'

import { db } from '@/lib/db'
import { feedbackReportImages, feedbackReports } from '@/lib/db/schema'
import type { NewFeedbackReport, NewFeedbackReportImage } from '@pts/db/types'

/** One stored picture: where it is and what it is. */
export type FeedbackImageFile = {
  storagePath: string
  mimeType: string
  size: number
}

/** A new report and its pictures, together or not at all. */
export async function insertFeedbackReportWithImages(
  report: NewFeedbackReport,
  images: Omit<NewFeedbackReportImage, 'reportId'>[]
): Promise<void> {
  await db.transaction(async tx => {
    await tx.insert(feedbackReports).values(report)
    if (images.length) {
      await tx
        .insert(feedbackReportImages)
        .values(images.map(image => ({ ...image, reportId: report.id! })))
    }
  })
}

/**
 * A report's pictures in order. A report from before the images table has
 * only its one screenshot on the report row: it comes back as the first.
 */
export async function listFeedbackImageFiles(
  reportId: string
): Promise<(FeedbackImageFile & { position: number })[]> {
  const rows = await db
    .select({
      position: feedbackReportImages.position,
      storagePath: feedbackReportImages.storagePath,
      mimeType: feedbackReportImages.mimeType,
      size: feedbackReportImages.size,
    })
    .from(feedbackReportImages)
    .where(eq(feedbackReportImages.reportId, reportId))
    .orderBy(feedbackReportImages.position)
  if (rows.length) return rows

  const [legacy] = await db
    .select({
      storagePath: feedbackReports.screenshotPath,
      mimeType: feedbackReports.screenshotMimeType,
      size: feedbackReports.screenshotSize,
    })
    .from(feedbackReports)
    .where(eq(feedbackReports.id, reportId))
    .limit(1)
  return legacy?.storagePath && legacy.mimeType
    ? [
        {
          position: 0,
          storagePath: legacy.storagePath,
          mimeType: legacy.mimeType,
          size: Math.max(1, legacy.size ?? 1),
        },
      ]
    : []
}

/** One picture of a report, by its place in the report's order. */
export async function getFeedbackImageFile(
  reportId: string,
  position: number
): Promise<FeedbackImageFile | null> {
  const [row] = await db
    .select({
      storagePath: feedbackReportImages.storagePath,
      mimeType: feedbackReportImages.mimeType,
      size: feedbackReportImages.size,
    })
    .from(feedbackReportImages)
    .where(
      and(
        eq(feedbackReportImages.reportId, reportId),
        eq(feedbackReportImages.position, position)
      )
    )
    .limit(1)
  if (row) return row
  const all = await listFeedbackImageFiles(reportId)
  return all.find(image => image.position === position) ?? null
}
