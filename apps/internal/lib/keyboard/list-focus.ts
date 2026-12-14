/**
 * Arrow-key moves through clickable rows and board cards.
 *
 * Rows are anything spread with `getClickableRowProps` (`data-clickable-row`),
 * in page order. Cards are `data-board-card` inside a `data-board-column`:
 * ↑/↓ stay in the column, ←/→ go to the card at the same height (or the
 * last one) in the next column that has any. Nothing here acts on a row;
 * Enter opens the focused one, as a click would.
 */

import { matchesShortcut } from './match'
import { SHORTCUTS } from './shortcuts'

const ROW_SELECTOR = '[data-clickable-row]'
const CARD_SELECTOR = '[data-board-card]'
const COLUMN_SELECTOR = '[data-board-column]'

type KeyEventLike = Pick<
  KeyboardEvent,
  'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'
>

export type ListMove = 'next' | 'previous' | 'left' | 'right'

/** Which move a keydown asks for, if any. */
export function listMoveFor(event: KeyEventLike): ListMove | null {
  if (matchesShortcut(event, SHORTCUTS.nextRow)) return 'next'
  if (matchesShortcut(event, SHORTCUTS.previousRow)) return 'previous'
  if (matchesShortcut(event, SHORTCUTS.leftColumn)) return 'left'
  if (matchesShortcut(event, SHORTCUTS.rightColumn)) return 'right'
  return null
}

function isShown(element: Element): boolean {
  return element.getClientRects().length > 0
}

function shown(root: ParentNode, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    isShown
  )
}

function focusInView(element: HTMLElement | undefined): boolean {
  if (!element) return false
  element.focus({ preventScroll: true })
  element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  return true
}

/** ↑/↓ from a focused row to the one above or below it on the page. */
export function moveRowFocus(from: HTMLElement, move: ListMove): boolean {
  if (move !== 'next' && move !== 'previous') return false
  const rows = shown(from.ownerDocument, ROW_SELECTOR)
  const index = rows.indexOf(from)
  if (index === -1) return false
  return focusInView(rows[move === 'next' ? index + 1 : index - 1])
}

/** A card's place in its lane, which renders only the cards near its view. */
function laneIndex(card: HTMLElement, cards: HTMLElement[]): number {
  const index = card.closest<HTMLElement>('[data-index]')?.dataset.index
  return index === undefined ? cards.indexOf(card) : Number(index)
}

/** Arrows from a focused board card: within its column, or across columns. */
function moveCardFocus(from: HTMLElement, move: ListMove): boolean {
  const column = from.closest(COLUMN_SELECTOR)
  if (!column) return false
  const cards = shown(column, CARD_SELECTOR)
  if (!cards.includes(from)) return false
  if (move === 'next' || move === 'previous') {
    const want = laneIndex(from, cards) + (move === 'next' ? 1 : -1)
    const find = () =>
      shown(column, CARD_SELECTOR).find(card => laneIndex(card, cards) === want)
    const target = find()
    if (target) return focusInView(target)
    // The lane scrolled away from the focused card, so its neighbour isn't
    // rendered: back to the card, then on once the lane has drawn there.
    if (want < 0 || !from.closest('[data-index]')) return false
    from.scrollIntoView({ block: 'nearest' })
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        focusInView(find())
      })
    )
    return true
  }

  // Across: the card at the same height in the next column that has any.
  const middle = (card: HTMLElement) => {
    const box = card.getBoundingClientRect()
    return box.top + box.height / 2
  }
  const height = middle(from)
  const columns = shown(from.ownerDocument, COLUMN_SELECTOR)
  const step = move === 'right' ? 1 : -1
  for (
    let at = columns.indexOf(column as HTMLElement) + step;
    at >= 0 && at < columns.length;
    at += step
  ) {
    const next = shown(columns[at], CARD_SELECTOR)
    if (next.length > 0) {
      const nearest = next.reduce((best, card) =>
        Math.abs(middle(card) - height) < Math.abs(middle(best) - height)
          ? card
          : best
      )
      return focusInView(nearest)
    }
  }
  return false
}

/**
 * ↓ with nothing focused: the first row or card on screen, so a list can
 * be walked without reaching for the mouse first.
 */
export function focusFirstListItem(doc: Document): boolean {
  const items = shown(doc, `${ROW_SELECTOR}, ${CARD_SELECTOR}`)
  // The first one on screen, so ↓ after scrolling doesn't jump to the top.
  const onScreen = items.find(item => item.getBoundingClientRect().top >= 0)
  return focusInView(onScreen ?? items[0])
}

/**
 * A board card's keydown: moves focus for an arrow pressed on the card itself
 * and says whether it did. Keys pressed in a control inside the card pass.
 */
export function moveCardFocusFrom(event: {
  target: EventTarget
  currentTarget: HTMLElement
  key: string
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  preventDefault: () => void
}): boolean {
  if (event.target !== event.currentTarget) return false
  const move = listMoveFor(event)
  if (!move) return false
  // Claimed even at an edge, so the page doesn't scroll under the focus.
  event.preventDefault()
  moveCardFocus(event.currentTarget, move)
  return true
}
