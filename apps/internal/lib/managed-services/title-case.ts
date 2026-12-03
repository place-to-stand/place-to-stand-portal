/** Short words kept lower case unless they open or close the title. */
const MINOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'in',
  'nor',
  'of',
  'on',
  'or',
  'the',
  'to',
  'vs',
  'with',
])

/**
 * Title Case for a runner-written title. Words that already carry a capital,
 * a digit or a symbol ("RLS", "OAuth", "package.json", "#244") are left as
 * written; plain lower-case words are capitalised, except minor words in the
 * middle of the title.
 */
export function toTitleCase(text: string): string {
  const parts = text.split(/(\s+)/)
  const wordIndexes = parts
    .map((part, i) => (part.trim() ? i : -1))
    .filter(i => i >= 0)
  const first = wordIndexes[0]
  const last = wordIndexes[wordIndexes.length - 1]

  return parts
    .map((part, i) => {
      if (!/^[a-z]+$/.test(part)) return part
      if (i !== first && i !== last && MINOR_WORDS.has(part)) return part
      return part[0].toUpperCase() + part.slice(1)
    })
    .join('')
}
