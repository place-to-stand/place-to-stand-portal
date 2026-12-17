/**
 * Keeps the frozen columns (styles/list-table.css) honest. The table gets
 * `data-freeze` while the select box and first column take at most half
 * of the list's width, so a wide first column never hides the rest, and
 * `data-scrolled` while the list is scrolled sideways, which draws their
 * edge, and `data-more-right` while columns sit off its right edge, which
 * fades that edge. The container's scroll padding keeps a focused cell from tabbing in
 * under them. A ref callback on a head: it runs when the table mounts and
 * cleans up when it goes.
 */
export function trackScroll(head: HTMLTableCellElement | null) {
  const table = head?.closest('table')
  const box = table?.closest<HTMLElement>('[data-slot=table-container]')
  const row = head?.parentElement
  if (!table || !box || !row) return
  const frozenWidth = () => {
    const [first, second] = [...row.children] as HTMLElement[]
    if (!first) return 0
    const select = first.dataset.slot?.startsWith('table-select')
    return (
      first.getBoundingClientRect().width +
      (select && second ? second.getBoundingClientRect().width : 0)
    )
  }
  const update = () => {
    const width = frozenWidth()
    const freeze = width > 0 && width <= box.clientWidth / 2
    table.toggleAttribute('data-freeze', freeze)
    table.toggleAttribute('data-scrolled', freeze && box.scrollLeft > 0)
    table.toggleAttribute(
      'data-more-right',
      box.scrollLeft + box.clientWidth < box.scrollWidth - 1
    )
    box.style.scrollPaddingInlineStart = freeze ? `${Math.ceil(width)}px` : ''
  }
  update()
  // Widths change with the window, a resize, or columns moved or hidden
  // (new head cells), so watch the box and every head.
  const sizes = new ResizeObserver(update)
  const watch = () => {
    sizes.disconnect()
    sizes.observe(box)
    for (const cell of row.children) sizes.observe(cell)
  }
  watch()
  const heads = new MutationObserver(() => {
    watch()
    update()
  })
  heads.observe(row, { childList: true })
  box.addEventListener('scroll', update, { passive: true })
  return () => {
    box.removeEventListener('scroll', update)
    sizes.disconnect()
    heads.disconnect()
  }
}
