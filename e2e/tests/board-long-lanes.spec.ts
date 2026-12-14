import { expect, test, type Locator, type Page } from '@playwright/test'
import postgres from 'postgres'

import { expectHealthy } from './helpers'

/**
 * Boards with hundreds of cards. A lane past 50 cards renders only the cards
 * near its view, so a drag no longer re-renders and measures every card on
 * the board (an "All tasks" board of 1,200 tasks froze for seconds on each
 * pick-up). Adds 320 made-up lead tasks On deck and 80 In progress, checks
 * that drags, menus and arrow keys still reach every card, then archives
 * them. Run only with E2E_WRITES=1.
 */
test.skip(!process.env.E2E_WRITES, 'set E2E_WRITES=1 on a throwaway database')
test.use({ viewport: { width: 1600, height: 1000 } })
test.describe.configure({ mode: 'serial' })

const PREFIX = 'Long lane task'
const ON_DECK = 320
const IN_PROGRESS = 80
const CORNER = { x: 10, y: 6 }

function localDb() {
  const url =
    process.env.E2E_AUTH_DATABASE_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    throw new Error('Long lane tests only write to a local database')
  }
  return postgres(url, { max: 1 })
}

test.beforeAll(async () => {
  const sql = localDb()
  try {
    await sql`update tasks set deleted_at = now() where title like ${PREFIX + ' %'} and deleted_at is null`
    await sql`
      with lead as (
        select id from leads where deleted_at is null order by created_at limit 1
      ), staff as (
        select id from users where lower(email) = 'ada@example.com'
      ), added as (
        insert into tasks (title, status, lead_id, created_by)
        select ${PREFIX} || ' ' || lpad(n::text, 3, '0'),
          (case when n <= ${ON_DECK} then 'ON_DECK' else 'IN_PROGRESS' end)::task_status,
          (select id from lead), (select id from staff)
        from generate_series(1, ${ON_DECK + IN_PROGRESS}) as n
        returning id
      )
      insert into task_assignees (task_id, user_id)
      select added.id, staff.id from added, staff`
  } finally {
    await sql.end()
  }
})

test.afterAll(async () => {
  const sql = localDb()
  try {
    await sql`update tasks set deleted_at = now() where title like ${PREFIX + ' %'} and deleted_at is null`
  } finally {
    await sql.end()
  }
})

async function statusOf(title: string) {
  const sql = localDb()
  try {
    const [row] = await sql<{ status: string }[]>`
      select status from tasks where title = ${title} and deleted_at is null`
    return row?.status ?? null
  } finally {
    await sql.end()
  }
}

const column = (page: Page, id: string) =>
  page.locator(`[data-board-column="${id}"]`)
const list = (page: Page, id: string) =>
  column(page, id).locator('[data-board-list]')
const cards = (page: Page, id: string) =>
  column(page, id).locator('[data-board-card]')
const cardIn = (page: Page, id: string, name: string) =>
  column(page, id).locator('[data-board-card]', { hasText: name })

async function openBoard(page: Page) {
  await page.goto('/my/tasks/board?assignee=all')
  await page.waitForLoadState('networkidle')
  await expectHealthy(page)
  await expect(cards(page, 'ON_DECK').first()).toBeVisible()
}

/** Reloads once the board's own refresh after a save has settled. */
async function reloadBoard(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.reload()
}

async function scrollLane(
  page: Page,
  id: string,
  to: 'top' | 'bottom' | number
) {
  // A lane guesses the height of cards it hasn't shown, so its end moves as
  // the last cards are measured: keep going until it stays put.
  for (let tries = 0; tries < 10; tries++) {
    const settled = await list(page, id).evaluate((node, where) => {
      const target =
        where === 'top' ? 0 : where === 'bottom' ? node.scrollHeight : where
      node.scrollTop = target
      return where !== 'bottom'
    }, to)
    // Let the lane render and measure the cards now in view.
    await page.waitForTimeout(300)
    if (settled) return
    const atEnd = await list(page, id).evaluate(
      node => node.scrollTop + node.clientHeight >= node.scrollHeight - 1
    )
    if (atEnd) return
  }
}

/** The titles of the cards a lane shows on screen, top to bottom. */
async function shownTitles(page: Page, id: string) {
  return list(page, id).evaluate(node => {
    const pane = node.getBoundingClientRect()
    return [...node.querySelectorAll<HTMLElement>('[data-board-card]')]
      .filter(card => {
        const box = card.getBoundingClientRect()
        return box.top >= pane.top - 1 && box.bottom <= pane.bottom + 1
      })
      .sort(
        (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
      )
      .map(card => card.querySelector('h3')?.textContent?.trim() ?? '')
  })
}

/** Scrolls a lane down from the top until the card shows; its titles then. */
async function scrollTo(page: Page, id: string, name: string) {
  for (let top = 0; top < 60_000; top += 400) {
    await scrollLane(page, id, top)
    if ((await shownTitles(page, id)).includes(name)) {
      await cardIn(page, id, name).evaluate(card =>
        card.scrollIntoView({ block: 'start' })
      )
      await page.waitForTimeout(300)
      return shownTitles(page, id)
    }
  }
  throw new Error(`${name} not found in ${id}`)
}

/**
 * The board's next order save, answered, and the board refresh that follows
 * it, read to the end. A reload while that refresh is still streaming in
 * cuts it off, and the router then loads the page again itself, aborting the
 * reload (NS_BINDING_ABORTED in Firefox).
 */
async function nextSave(page: Page) {
  await page.waitForResponse(
    response =>
      response.url().includes('/api/my-tasks/reorder') && response.ok()
  )
  const refresh = await page.waitForResponse(
    response =>
      response.url().includes('/my/tasks/board?assignee=') &&
      response.request().headers()['rsc'] === '1' &&
      !response.request().headers()['next-router-prefetch']
  )
  await refresh.finished()
}

async function drag(page: Page, card: Locator, to: { x: number; y: number }) {
  const from = (await card.boundingBox())!
  await page.mouse.move(from.x + CORNER.x, from.y + CORNER.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 5 })
  await page.mouse.move(to.x, to.y, { steps: 15 })
  await page.mouse.up()
  await page.waitForTimeout(250)
}

test('a long lane renders only the cards near its view', async ({ page }) => {
  await openBoard(page)
  const count = Number(
    await column(page, 'ON_DECK').locator('.tabular-nums').first().innerText()
  )
  expect(count).toBeGreaterThanOrEqual(ON_DECK)
  expect(await cards(page, 'ON_DECK').count()).toBeLessThan(40)

  // The last card is there once the lane scrolls to it.
  await scrollLane(page, 'ON_DECK', 'bottom')
  await expect(cards(page, 'ON_DECK').last()).toBeInViewport()

  // A drag keeps the board small: the cards aren't all rendered for it.
  const [top] = await shownTitles(page, 'ON_DECK')
  const card = cardIn(page, 'ON_DECK', top!)
  const from = (await card.boundingBox())!
  await page.mouse.move(from.x + CORNER.x, from.y + CORNER.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 5 })
  await expect(page.locator('[data-board-dragging]')).toHaveCount(1)
  expect(await page.locator('[data-board-card]').count()).toBeLessThan(150)
  await page.keyboard.press('Escape')
  await page.mouse.up()
})

test('a card from far down a long lane drags to another lane and saves', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'bottom')
  const titles = await shownTitles(page, 'ON_DECK')
  const name = titles.at(-2)!
  const target = (await column(page, 'BLOCKED').boundingBox())!
  const saved = nextSave(page)
  await drag(page, cardIn(page, 'ON_DECK', name), {
    x: target.x + target.width / 2,
    y: target.y + 120,
  })
  await expect(cardIn(page, 'BLOCKED', name)).toHaveCount(1)
  await expect.poll(() => statusOf(name)).toBe('BLOCKED')

  await saved
  await reloadBoard(page)
  await page.waitForLoadState('networkidle')
  await expect(cardIn(page, 'BLOCKED', name)).toHaveCount(1)
})

test('a drag within a scrolled long lane lands between the cards it was dropped between', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 6000)
  const before = await shownTitles(page, 'ON_DECK')
  expect(before.length).toBeGreaterThanOrEqual(4)
  const [moved, , , below] = before
  // Drop on the lower half of the fourth card: it lands just after it.
  const over = (await cardIn(page, 'ON_DECK', below!).boundingBox())!
  const saved = nextSave(page)
  await drag(page, cardIn(page, 'ON_DECK', moved!), {
    x: over.x + over.width / 2,
    y: over.y + over.height * 0.75,
  })
  const expected = [...before.slice(1, 4), moved!]
  await expect
    .poll(async () => (await shownTitles(page, 'ON_DECK')).slice(0, 4))
    .toEqual(expected)

  // Saved: the same order after a reload.
  await saved
  await reloadBoard(page)
  await page.waitForLoadState('networkidle')
  const after = await scrollTo(page, 'ON_DECK', expected[0]!)
  const at = after.indexOf(expected[0]!)
  expect(at).toBeGreaterThanOrEqual(0)
  expect(after.slice(at, at + 4)).toEqual(expected)
})

test('Send to bottom moves a card to the end of a long lane', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  const [name] = await shownTitles(page, 'ON_DECK')
  await cardIn(page, 'ON_DECK', name!).click({
    button: 'right',
    position: CORNER,
  })
  const saved = nextSave(page)
  await page.getByRole('menuitem', { name: 'Send to bottom' }).click()
  await scrollLane(page, 'ON_DECK', 'bottom')
  await expect
    .poll(async () => (await shownTitles(page, 'ON_DECK')).at(-1))
    .toBe(name)

  await saved
  await reloadBoard(page)
  await page.waitForLoadState('networkidle')
  await scrollLane(page, 'ON_DECK', 'bottom')
  await expect
    .poll(async () => (await shownTitles(page, 'ON_DECK')).at(-1))
    .toBe(name)
})

test('a group drag takes selected cards out of a long lane', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 3000)
  const names = (await shownTitles(page, 'ON_DECK')).slice(0, 3)
  await cardIn(page, 'ON_DECK', names[0]!).click({
    position: CORNER,
    modifiers: ['ControlOrMeta'],
  })
  await cardIn(page, 'ON_DECK', names[2]!).click({
    position: CORNER,
    modifiers: ['Shift'],
  })
  await expect(
    page.getByRole('toolbar', { name: /Bulk actions/ })
  ).toContainText('3')
  const target = (await column(page, 'IN_PROGRESS').boundingBox())!
  await drag(page, cardIn(page, 'ON_DECK', names[1]!), {
    x: target.x + target.width / 2,
    y: target.y + 120,
  })
  for (const name of names) {
    await expect(cardIn(page, 'IN_PROGRESS', name)).toHaveCount(1)
    await expect.poll(() => statusOf(name)).toBe('IN_PROGRESS')
  }
  await page.keyboard.press('Escape')
})

test('arrow keys walk down a long lane past the first screen', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  const first = cards(page, 'ON_DECK').first()
  const firstTitle = await first.locator('h3').innerText()
  await first.focus()
  for (let step = 0; step < 30; step++) await page.keyboard.press('ArrowDown')
  const focused = page.locator('[data-board-card]:focus')
  await expect(focused).toHaveCount(1)
  await expect(focused).toBeInViewport()
  const scrolled = await list(page, 'ON_DECK').evaluate(node => node.scrollTop)
  expect(scrolled).toBeGreaterThan(1000)
  // Thirty cards down, not stuck at the end of what first rendered.
  const titles = await shownTitles(page, 'ON_DECK')
  const focusedTitle = await focused.locator('h3').innerText()
  expect(focusedTitle).not.toBe(firstTitle)
  expect(titles).not.toContain(firstTitle)
})

test('a card dragged to the edge of a long lane rides the scroll down', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  const [name] = await shownTitles(page, 'ON_DECK')
  const card = cardIn(page, 'ON_DECK', name!)
  const pane = (await list(page, 'ON_DECK').boundingBox())!
  const from = (await card.boundingBox())!
  await page.mouse.move(from.x + CORNER.x, from.y + CORNER.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 5 })
  const saved = nextSave(page)
  // Near the lane's bottom edge the board scrolls the lane under the card,
  // past the cards first rendered; the dragged card stays held.
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 10, {
    steps: 15,
  })
  await expect
    .poll(() => list(page, 'ON_DECK').evaluate(node => node.scrollTop), {
      timeout: 10_000,
    })
    .toBeGreaterThan(3000)
  await expect(page.locator('[data-board-dragging]')).toHaveCount(1)
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2, {
    steps: 5,
  })
  await page.mouse.up()
  await page.waitForTimeout(500)

  // It landed in view, far down the lane, and saved there.
  await expect(cardIn(page, 'ON_DECK', name!)).toBeInViewport()
  expect(await shownTitles(page, 'ON_DECK')).toContain(name)
  await saved
  await reloadBoard(page)
  await page.waitForLoadState('networkidle')
  await scrollLane(page, 'ON_DECK', 'top')
  expect(await shownTitles(page, 'ON_DECK')).not.toContain(name)
})

test('a drag cancelled after the lane scrolled leaves the card in its place', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  const [name] = await shownTitles(page, 'ON_DECK')
  const card = cardIn(page, 'ON_DECK', name!)
  const pane = (await list(page, 'ON_DECK').boundingBox())!
  const from = (await card.boundingBox())!
  await page.mouse.move(from.x + CORNER.x, from.y + CORNER.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 5 })
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 10, {
    steps: 15,
  })
  await expect
    .poll(() => list(page, 'ON_DECK').evaluate(node => node.scrollTop))
    .toBeGreaterThan(3000)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  // Nothing moved: the card is still first in the lane.
  await page.waitForTimeout(500)
  await scrollLane(page, 'ON_DECK', 'top')
  expect((await shownTitles(page, 'ON_DECK'))[0]).toBe(name)
  await reloadBoard(page)
  await page.waitForLoadState('networkidle')
  await scrollLane(page, 'ON_DECK', 'top')
  expect((await shownTitles(page, 'ON_DECK'))[0]).toBe(name)
})

test('a drop onto cards shown mid-drag lands where it was dropped', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  await scrollLane(page, 'IN_PROGRESS', 'top')
  const [name] = await shownTitles(page, 'IN_PROGRESS')
  const card = cardIn(page, 'IN_PROGRESS', name!)
  const from = (await card.boundingBox())!
  const pane = (await list(page, 'ON_DECK').boundingBox())!
  await page.mouse.move(from.x + CORNER.x, from.y + CORNER.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 5 })
  // Into On deck, then down to its edge: the lane scrolls and shows cards
  // it hadn't measured.
  await page.mouse.move(pane.x + pane.width / 2, pane.y + 200, { steps: 10 })
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height - 10, {
    steps: 10,
  })
  await expect
    .poll(() => list(page, 'ON_DECK').evaluate(node => node.scrollTop))
    .toBeGreaterThan(2000)
  // Stop scrolling, then hover the lower half of a card mid-lane.
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2, {
    steps: 5,
  })
  await page.waitForTimeout(400)
  const over = await list(page, 'ON_DECK').evaluate((node, dragged) => {
    const middle = node.getBoundingClientRect().top + node.clientHeight / 2
    const cards = [...node.querySelectorAll<HTMLElement>('[data-board-card]')]
      .filter(card => !card.textContent?.includes(dragged))
      .map(card => ({ card, box: card.getBoundingClientRect() }))
      .filter(({ box }) => box.bottom > middle - 200 && box.top < middle + 200)
    const { box } = cards[1]!
    return { y: box.top + box.height * 0.75 }
  }, name!)
  await page.mouse.move(pane.x + pane.width / 2, over.y, { steps: 8 })
  await page.waitForTimeout(400)
  // The drop slot (the dragged card's own place in the lane) sits next to
  // the card under the pointer: the lane's drop targets match the screen.
  const order = await list(page, 'ON_DECK').evaluate(
    (node, { dragged, y }) => {
      const cards = [...node.querySelectorAll<HTMLElement>('[data-board-card]')]
        .map(card => ({
          title: card.querySelector('h3')!.textContent!.trim(),
          box: card.getBoundingClientRect(),
        }))
        .sort((a, b) => a.box.top - b.box.top)
      // The card under the pointer, or the nearest when it's over a gap.
      const gap = (box: DOMRect) =>
        y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0
      const under = cards
        .filter(card => card.title !== dragged)
        .sort((a, b) => gap(a.box) - gap(b.box))[0]
      return {
        titles: cards.map(card => card.title),
        under: under?.title ?? null,
      }
    },
    { dragged: name!, y: over.y }
  )
  expect(order.under).not.toBeNull()
  const slot = order.titles.indexOf(name!)
  expect(
    Math.abs(slot - order.titles.indexOf(order.under!)),
    order.titles.join(' | ')
  ).toBe(1)
  const before = order.titles[slot - 1]
  await page.mouse.up()
  await page.waitForTimeout(500)
  // It lands in that slot.
  const titles = await shownTitles(page, 'ON_DECK')
  expect(titles[titles.indexOf(name!) - 1]).toBe(before)
  await expect.poll(() => statusOf(name!)).toBe('ON_DECK')
})

test('a long lane opens where it was left', async ({ page }) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  // Wheel down far, so every card on the way is guessed, not measured.
  const pane = (await list(page, 'ON_DECK').boundingBox())!
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2)
  for (let step = 0; step < 12; step++) {
    await page.mouse.wheel(0, 2000)
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(400)
  const [first] = await shownTitles(page, 'ON_DECK')
  await page.goto('/my/home')
  await page.waitForLoadState('networkidle')
  await page.goBack()
  await page.waitForLoadState('networkidle')
  await expect
    .poll(async () => (await shownTitles(page, 'ON_DECK'))[0])
    .toBe(first)
})

test('focus survives the lane scrolling away, and ← → keep the height', async ({
  page,
}) => {
  await openBoard(page)
  await scrollLane(page, 'ON_DECK', 'top')
  await scrollLane(page, 'IN_PROGRESS', 'top')
  const titles = await shownTitles(page, 'ON_DECK')
  const card = cardIn(page, 'ON_DECK', titles[2]!)
  await card.focus()
  await scrollLane(page, 'ON_DECK', 20_000)
  await expect(card).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(cardIn(page, 'ON_DECK', titles[3]!)).toBeFocused()

  // Right goes to the In progress card beside it, not to one far away.
  const left = (await cardIn(page, 'ON_DECK', titles[3]!).boundingBox())!
  await page.keyboard.press('ArrowRight')
  const focused = page.locator(
    '[data-board-column="IN_PROGRESS"] [data-board-card]:focus'
  )
  await expect(focused).toHaveCount(1)
  const right = (await focused.boundingBox())!
  expect(Math.abs(right.y - left.y)).toBeLessThan(right.height + 12)
})
