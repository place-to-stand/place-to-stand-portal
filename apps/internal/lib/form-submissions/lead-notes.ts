import { escapeHtml } from '@/lib/cli/markdown'

/**
 * A visitor's message as lead notes (TipTap HTML): every character escaped,
 * so nothing typed on the public form becomes markup. Blank lines start a
 * paragraph; single line breaks stay line breaks.
 */
export function submissionMessageToNotesHtml(
  message: string | null
): string | null {
  const text = message?.replace(/\r\n?/g, '\n').trim()
  if (!text) return null
  return text
    .split(/\n\s*\n/)
    .map(
      paragraph =>
        `<p>${paragraph
          .split('\n')
          .map(line => escapeHtml(line))
          .join('<br>')}</p>`
    )
    .join('')
}
