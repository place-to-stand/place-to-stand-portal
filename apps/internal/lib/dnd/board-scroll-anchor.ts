/**
 * Where a board lane is scrolled to, by card: the first card on screen and
 * how far the lane is scrolled past its top. A lane renders only the cards
 * near its view, guessing the height of the rest, so a pixel offset saved
 * from one visit lands on another card the next; a card id doesn't.
 */
export type BoardScrollAnchor = {
  /** The lane's scrollTop when saved. */
  top: number
  /** The first card on screen, if any. */
  card?: string
  /** How far the lane's top sits below that card's top. */
  offset?: number
}

/** Asks a lane (`BoardCardList`) to bring a card into range. */
export const BOARD_SCROLL_TO_CARD_EVENT = 'board:scroll-to-card'

const CARD_SELECTOR = '[data-board-card]'

/** The first card at or below the pane's top edge, and where it sits. */
export function readScrollAnchor(pane: HTMLElement): BoardScrollAnchor {
  const top = pane.scrollTop
  if (top <= 0) return { top: 0 }
  const paneTop = pane.getBoundingClientRect().top
  let best: { card: string; offset: number } | null = null
  for (const card of pane.querySelectorAll<HTMLElement>(CARD_SELECTOR)) {
    const box = card.getBoundingClientRect()
    if (box.bottom <= paneTop) continue
    const offset = paneTop - box.top
    // The topmost card still showing: the largest offset that isn't past it.
    if (!best || offset > best.offset) {
      best = { card: card.dataset.boardCard ?? '', offset }
    }
  }
  return best?.card ? { top, card: best.card, offset: best.offset } : { top }
}

/** Old saves hold a bare number; new ones the JSON of an anchor. */
export function parseScrollAnchor(
  stored: string | null
): BoardScrollAnchor | null {
  if (!stored) return null
  if (/^\d+(\.\d+)?$/.test(stored)) return { top: Number(stored) }
  try {
    const value = JSON.parse(stored) as Partial<BoardScrollAnchor>
    if (typeof value.top !== 'number' || !Number.isFinite(value.top))
      return null
    return {
      top: value.top,
      ...(typeof value.card === 'string' && typeof value.offset === 'number'
        ? { card: value.card, offset: value.offset }
        : {}),
    }
  } catch {
    return null
  }
}

function findCard(pane: HTMLElement, id: string) {
  return pane.querySelector<HTMLElement>(
    `[data-board-card="${CSS.escape(id)}"]`
  )
}

/** Puts the anchor card back at its place, if it's rendered. */
function alignToCard(
  pane: HTMLElement,
  id: string,
  offset: number
): 'missing' | 'moved' | 'still' {
  const card = findCard(pane, id)
  if (!card) return 'missing'
  const delta =
    card.getBoundingClientRect().top + offset - pane.getBoundingClientRect().top
  if (Math.abs(delta) < 1) return 'still'
  pane.scrollTop += delta
  return 'moved'
}

/** Frames a restore keeps at it, about a second. */
const RESTORE_FRAMES = 60
/** Frames the card must hold still before the restore stops. */
const STILL_FRAMES = 3
/**
 * Input that means the reader has taken over, anywhere on the page (a drag
 * or a key in another lane counts too): every restore stops at once.
 */
const READER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/** The restore running on each lane, so a new one replaces it. */
const running = new WeakMap<HTMLElement, () => void>()

/** Stops the restore running on a lane, if any. */
export function stopScrollRestore(pane: HTMLElement) {
  running.get(pane)?.()
}

/**
 * Scrolls a lane back to a saved anchor: to the pixel offset first, then to
 * the saved card. A card the lane hasn't rendered is brought into range
 * first (the lane listens for `BOARD_SCROLL_TO_CARD_EVENT`). Cards measure
 * as they show and move the ones below, so it keeps the card in place until
 * it holds still, for a second at most, and stops when the reader acts or
 * another restore starts on the lane.
 */
export function restoreScrollAnchor(
  pane: HTMLElement,
  anchor: BoardScrollAnchor
) {
  stopScrollRestore(pane)
  pane.scrollTop = anchor.top
  const { card, offset } = anchor
  if (!card || offset === undefined) return
  let frames = 0
  let still = 0
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    if (running.get(pane) === stop) running.delete(pane)
    READER_INPUT.forEach(type =>
      window.removeEventListener(type, stop, { capture: true })
    )
  }
  running.set(pane, stop)
  READER_INPUT.forEach(type =>
    window.addEventListener(type, stop, { capture: true, passive: true })
  )
  const step = () => {
    if (stopped) return
    if (!pane.isConnected) return stop()
    const placed = alignToCard(pane, card, offset)
    if (placed === 'still') still++
    else still = 0
    if (placed === 'missing')
      pane.dispatchEvent(
        new CustomEvent(BOARD_SCROLL_TO_CARD_EVENT, { detail: { id: card } })
      )
    if (still >= STILL_FRAMES || frames++ >= RESTORE_FRAMES) return stop()
    requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
