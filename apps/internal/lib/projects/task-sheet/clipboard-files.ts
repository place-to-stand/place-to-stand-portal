/** The parts of a paste's `DataTransfer` that decide what was pasted. */
type ClipboardLike = Pick<DataTransfer, 'files' | 'types'>

/**
 * The files a paste carries, or none when it is a text paste. A screenshot
 * or a file copied in Finder or Explorer arrives as files (with at most the
 * file name as plain text). Copying from a web page, Word or a spreadsheet
 * can bring a picture of the selection along, but always with HTML: that
 * paste is text, and stays with the editor.
 */
export function filesFromClipboard(data: ClipboardLike | null): File[] {
  if (!data || data.files.length === 0) return []
  if (data.types.includes('text/html')) return []
  return Array.from(data.files)
}
