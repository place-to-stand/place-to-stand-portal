import { useRef } from 'react'

const PLACEHOLDER = 'Type, then press Enter'

/**
 * The field for a text mark, drawn as the mark will be: its top left corner
 * where the screenshot was clicked, at the mark's size and colour, so the
 * text stays where it was typed.
 */
export function EditorTextField({
  left,
  top,
  size,
  pen,
  widthFor,
  value,
  onChange,
  onCommit,
  onDrop,
}: {
  left: number
  top: number
  /** Screen pixels per unit of the mark's own sizes. */
  size: number
  pen: string
  /** The mark's width on screen for a text, to grow the field as it is typed. */
  widthFor: (text: string) => number
  value: string
  onChange: (value: string) => void
  /** Enter or leaving the field keeps the text. */
  onCommit: (refocus: boolean) => void
  /** Escape drops the text, not the whole markup. */
  onDrop: () => void
}) {
  // Escape moves focus away, and that blur must not keep the text.
  const dropped = useRef(false)
  return (
    <input
      className='absolute border-0 font-semibold text-white shadow-md ring-2 ring-white/60 outline-none placeholder:text-white/70'
      style={{
        left,
        top,
        width: Math.ceil(widthFor(value || PLACEHOLDER)) + 2,
        backgroundColor: pen,
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        fontSize: 15 * size,
        lineHeight: `${15 * size}px`,
        padding: 7 * size,
        borderRadius: 6 * size,
      }}
      // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the text was just placed; typing goes straight in
      autoFocus
      aria-label='Text'
      placeholder={PLACEHOLDER}
      value={value}
      maxLength={120}
      // Leading spaces would be trimmed off the label and move it.
      onChange={event => onChange(event.target.value.trimStart())}
      onBlur={() => {
        if (!dropped.current) onCommit(false)
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          onCommit(true)
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          dropped.current = true
          onDrop()
        }
      }}
    />
  )
}
