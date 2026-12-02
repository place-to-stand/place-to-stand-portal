import { linkParts } from '@/lib/text/link-parts'

/**
 * Text someone typed, with its web addresses as links that open in a new tab.
 * Line breaks are kept by the caller (`whitespace-pre-wrap`).
 */
export function LinkedText({ text }: { text: string }) {
  return linkParts(text).map((part, index) =>
    part.href ? (
      <a
        key={index}
        href={part.href}
        target='_blank'
        rel='noopener noreferrer nofollow'
        className='text-foreground font-medium break-all underline underline-offset-4'
      >
        {part.text}
      </a>
    ) : (
      <span key={index}>{part.text}</span>
    )
  )
}
