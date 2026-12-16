/**
 * Narrowest the column can go and still show its whole header label and
 * sort arrow: its width now, less the room the label row leaves empty and
 * the label's own share, plus the label's text.
 */
export function labelFloor(head: HTMLElement) {
  const label = head.querySelector<HTMLElement>('[data-column-label]')
  if (!label) return 0
  const range = document.createRange()
  range.selectNodeContents(label)
  const text = range.getBoundingClientRect().width
  const room = label.getBoundingClientRect().width
  // Empty space in each box from the label out to the header cell: its
  // content box less what its laid-out children (label, arrow, spacers, a
  // ?) span. Overlays such as the resize edge are positioned, so they
  // don't count.
  let empty = 0
  for (let box = label.parentElement; box; box = box.parentElement) {
    const rect = box.getBoundingClientRect()
    const style = getComputedStyle(box)
    const inner =
      rect.width -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight)
    const kids = [...box.children]
      .filter(
        kid =>
          kid.getClientRects().length > 0 &&
          getComputedStyle(kid).position !== 'absolute'
      )
      .map(kid => kid.getBoundingClientRect())
    const used = kids.length
      ? Math.max(...kids.map(r => r.right)) - Math.min(...kids.map(r => r.left))
      : 0
    empty += Math.max(0, inner - used)
    if (box === head) break
  }
  return Math.ceil(head.getBoundingClientRect().width - empty - room + text)
}
