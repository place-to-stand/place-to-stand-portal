/** A run of plain text, or a web address to show as a link. */
export type LinkPart = { text: string; href?: string }

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi
/** Punctuation that ends a sentence, not the address ("see https://a.b."). */
const TRAILING = /[.,;:!?)\]}]+$/

/**
 * Splits text people typed into plain runs and http(s) addresses. Only
 * http(s) becomes a link, so a typed `javascript:` stays text.
 */
export function linkParts(text: string): LinkPart[] {
  const parts: LinkPart[] = []
  let last = 0
  for (const match of text.matchAll(URL_PATTERN)) {
    let url = match[0]
    const trail = TRAILING.exec(url)?.[0] ?? ''
    // A closing bracket belongs to the address when it opened one ("/wiki/A_(b)").
    const keep = trail.startsWith(')') && url.includes('(') ? 1 : 0
    url = url.slice(0, url.length - trail.length + keep)
    const start = match.index
    if (start > last) parts.push({ text: text.slice(last, start) })
    parts.push({ text: url, href: url })
    last = start + url.length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}
