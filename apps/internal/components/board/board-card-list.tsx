'use client'

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
  type RefObject,
  type UIEventHandler,
} from 'react'
import { useDndContext } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import {
  defaultRangeExtractor,
  measureElement as measureCard,
  useVirtualizer,
} from '@tanstack/react-virtual'

import { BOARD_DROP_ANIMATION_MS } from '@/lib/dnd/kanban'
import { BOARD_SCROLL_TO_CARD_EVENT } from '@/lib/dnd/board-scroll-anchor'

/** The lane's `gap-3` between cards. */
const CARD_GAP_PX = 12
/** Cards rendered above and below the view: arrow keys reach the next one. */
const OVERSCAN = 8
/** A lane's height until the browser says otherwise. */
const INITIAL_PANE_PX = 900
/**
 * A card not yet shown is guessed at the typical height of the cards shown
 * so far (any lane, before the lane opened), so a lane far from its top
 * lands close to the right card.
 */
let typicalCardPx = 120

type BoardCardListProps<T extends { id: string }> = {
  columnId: string
  items: readonly T[]
  renderCard: (item: T, index: number) => ReactNode
  scrollRef?: RefObject<HTMLDivElement | null>
  onScroll?: UIEventHandler<HTMLDivElement>
  /** Below the last card, inside the scroll pane. */
  footer?: ReactNode
}

/**
 * A lane's scrolling list of cards: the sortable list dnd-kit drags in.
 *
 * Only the cards near the view are rendered (a few either side), however
 * long the lane. A drag re-renders and measures every card rendered, so an
 * "All tasks" board of 1,200 cards froze for seconds on each pick-up.
 * The card being dragged (and for a moment after the drop, while it flies
 * home) and the focused card stay rendered wherever the lane scrolls.
 */
export function BoardCardList<T extends { id: string }>({
  columnId,
  items,
  renderCard,
  scrollRef,
  onScroll,
  footer,
}: BoardCardListProps<T>) {
  const { active, measureDroppableContainers } = useDndContext()
  const activeId = active ? String(active.id) : null
  // The last dragged card stays rendered through the drop animation, so a
  // cancelled or refused drop still flies back to it (and scrolls it into
  // view) after the lane scrolled away from it.
  const [landing, setLanding] = useState<string | null>(null)
  const [lastActive, setLastActive] = useState<string | null>(null)
  if (activeId !== lastActive) {
    setLastActive(activeId)
    if (!activeId && lastActive) setLanding(lastActive)
  }
  useEffect(() => {
    if (!landing) return
    const timer = window.setTimeout(
      () => setLanding(null),
      BOARD_DROP_ANIMATION_MS + 150
    )
    return () => window.clearTimeout(timer)
  }, [landing])

  return (
    // No scroll anchoring: when a card sent to the top or bottom from its
    // menu was the column's scroll anchor, the browser would scroll the
    // column after it.
    <div
      ref={scrollRef}
      onScroll={onScroll}
      data-board-list=''
      className='flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto [overflow-anchor:none]'
    >
      <SortableContext
        id={columnId}
        items={items.map(item => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <VirtualCards
          items={items}
          renderCard={renderCard}
          heldId={activeId ?? landing}
          dragging={activeId !== null}
          remeasure={measureDroppableContainers}
        />
      </SortableContext>
      {footer}
    </div>
  )
}

function VirtualCards<T extends { id: string }>({
  items,
  renderCard,
  heldId,
  dragging,
  remeasure,
}: {
  items: readonly T[]
  renderCard: (item: T, index: number) => ReactNode
  heldId: string | null
  dragging: boolean
  remeasure: (ids: string[]) => void
}) {
  // The lane's scroll pane: SortableContext renders nothing of its own.
  const listRef = useRef<HTMLDivElement | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const pinned = [heldId, focusedId].flatMap(id => {
    if (!id) return []
    const index = items.findIndex(item => item.id === id)
    return index >= 0 ? [index] : []
  })

  // Unmeasured cards keep one guess for the lane's life: the virtualizer
  // places them afresh on every render, and a guess that drifted as cards
  // were measured would move every card below the top, under the reader.
  const [estimate] = useState(() => typicalCardPx)

  // The virtualizer re-renders this list itself as the lane scrolls, so the
  // React Compiler leaves it alone; nothing here is handed on memoized.
  // oxlint-disable-next-line react-compiler/incompatible-library -- TanStack Virtual, see above
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => listRef.current?.parentElement ?? null,
    estimateSize: () => estimate,
    measureElement: (element, entry, instance) => {
      const size = measureCard(element, entry, instance)
      if (size > 0) typicalCardPx = Math.round(typicalCardPx * 0.9 + size * 0.1)
      return size
    },
    gap: CARD_GAP_PX,
    overscan: OVERSCAN,
    // Before the pane is measured (the server render and hydration), show
    // the lane's first cards rather than none.
    initialRect: { width: 0, height: INITIAL_PANE_PX },
    getItemKey: index => items[index]?.id ?? index,
    rangeExtractor: range => {
      const indexes = defaultRangeExtractor(range)
      const extra = [...new Set(pinned)].filter(
        index => !indexes.includes(index)
      )
      return extra.length
        ? [...indexes, ...extra].sort((a, b) => a - b)
        : indexes
    },
  })

  const rows = virtualizer.getVirtualItems()
  const layout = rows.map(row => `${row.key}:${row.start}`).join()

  // dnd-kit measures the cards as they mount, before the virtualizer has
  // moved them to their measured places. Mid-drag, measure them again once
  // they're there, so the drop targets match what's on screen.
  useLayoutEffect(() => {
    if (!dragging) return
    remeasure(
      layout ? layout.split(',').map(entry => entry.split(':')[0]!) : []
    )
  }, [dragging, layout, remeasure])

  // A saved scroll place names a card (`useColumnScrollPersistence`): bring
  // it into range, so the lane opens on that card, not on a guess.
  useEffect(() => {
    const pane = listRef.current?.parentElement
    if (!pane) return
    const onScrollTo = (event: Event) => {
      const { id } = (event as CustomEvent<{ id: string }>).detail
      const index = items.findIndex(item => item.id === id)
      if (index >= 0) virtualizer.scrollToIndex(index, { align: 'start' })
    }
    pane.addEventListener(BOARD_SCROLL_TO_CARD_EVENT, onScrollTo)
    return () =>
      pane.removeEventListener(BOARD_SCROLL_TO_CARD_EVENT, onScrollTo)
  }, [items, virtualizer])

  // The focused card stays rendered, so focus isn't lost when the lane
  // scrolls away from it.
  const trackFocus = (event: FocusEvent<HTMLDivElement>) => {
    const card = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-board-card]'
    )
    setFocusedId(card?.dataset.boardCard ?? null)
  }

  return (
    <div
      ref={listRef}
      className='relative w-full shrink-0'
      style={{ height: virtualizer.getTotalSize() }}
      onFocus={trackFocus}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocusedId(null)
      }}
    >
      {rows.map(row => {
        const item = items[row.index]
        if (!item) return null
        return (
          <div
            key={row.key}
            ref={virtualizer.measureElement}
            data-index={row.index}
            className='absolute inset-x-0 top-0'
            style={{ transform: `translateY(${row.start}px)` }}
          >
            {renderCard(item, row.index)}
          </div>
        )
      })}
    </div>
  )
}
