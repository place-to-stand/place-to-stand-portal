import { useRef } from 'react'

/** The field for a text mark, placed where the screenshot was clicked. */
export function EditorTextField({
  left,
  top,
  value,
  onChange,
  onCommit,
  onDrop,
}: {
  left: number
  top: number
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
      className='bg-popover text-popover-foreground focus-visible:ring-ring/50 absolute w-56 -translate-y-1/2 rounded-md border px-2 py-1 text-sm shadow-md outline-none focus-visible:ring-[3px]'
      style={{ left, top }}
      // oxlint-disable-next-line jsx-a11y-js/no-autofocus -- the text was just placed; typing goes straight in
      autoFocus
      aria-label='Text'
      placeholder='Type, then press Enter'
      value={value}
      maxLength={120}
      onChange={event => onChange(event.target.value)}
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
