import { expect, test, type Locator, type Page } from '@playwright/test'

import { expectHealthy } from './helpers'

/**
 * Each person picks, orders and resizes a list's columns, saved for them and
 * that list only (table.md, "Columns"). Changes the signed-in admin's saved
 * layouts, so it runs only with E2E_WRITES=1, and puts each list back with
 * Reset at the end.
 */
test.skip(!process.env.E2E_WRITES, 'set E2E_WRITES=1 on a throwaway database')
test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1600, height: 1000 } })

/** Every list page on the column model. */
const LISTS = [
  '/companies',
  '/companies/archive',
  '/people',
  '/people/archive',
  '/projects',
  '/projects/archive',
  '/invoices',
  '/time-logs',
  '/hour-blocks',
  '/submissions',
  '/submissions/archive',
  '/feedback',
  '/leads/archive',
  '/managed-services/harbor-pine',
  '/managed-services/harbor-pine/findings',
  '/managed-services/harbor-pine/runs',
  '/managed-services/harbor-pine/memory',
  '/reference/design-system',
]

const columnsButton = (page: Page) =>
  page.locator('[data-slot=list-columns-button]').first()
const headCell = (page: Page, label: string) =>
  page.locator('table').first().locator('thead th', { hasText: label })
const headLabels = (page: Page) =>
  page
    .locator('table')
    .first()
    .locator('thead th')
    .evaluateAll(cells =>
      cells.map(cell => (cell.textContent ?? '').trim()).filter(Boolean)
    )

/** Waits until the layout's save (debounced) has reached the server. */
async function settle(page: Page) {
  await page.waitForTimeout(900)
  await page.waitForLoadState('networkidle')
}

async function openMenu(page: Page) {
  await columnsButton(page).click()
  await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible()
}

async function resetList(page: Page) {
  await openMenu(page)
  const reset = page.getByRole('button', { name: 'Reset' })
  if (await reset.isEnabled()) await reset.click()
  await page.keyboard.press('Escape')
  await settle(page)
}

for (const path of LISTS) {
  test(`${path} has the Columns button and resizable heads`, async ({
    page,
  }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expectHealthy(page)
    await expect(columnsButton(page)).toBeVisible()
    // Every column but the one that takes the rest has a grab edge (an
    // empty list shows its empty state instead of a table).
    if ((await page.locator('table:has(thead)').count()) === 0) return
    const separators = page.locator('thead [role=separator]')
    expect(await separators.count()).toBeGreaterThan(0)
  })
}

test.describe('a saved layout', () => {
  // Each test starts from the defaults, whatever an earlier run left.
  test.beforeEach(async ({ page }) => {
    await page.goto('/companies')
    await page.waitForLoadState('networkidle')
    await resetList(page)
  })

  test('hiding a column shows at once and stays after a reload', async ({
    page,
  }) => {
    await expect(headCell(page, 'Tags')).toHaveCount(1)

    await openMenu(page)
    await page.getByRole('checkbox', { name: 'Tags', exact: true }).click()
    // The table changes before anything is saved.
    await expect(headCell(page, 'Tags')).toHaveCount(0, { timeout: 500 })
    await expect(columnsButton(page)).toHaveAccessibleName('Columns, 3 hidden')
    // The first column hides and moves like the rest.
    await expect(
      page.getByRole('checkbox', { name: 'Company', exact: true })
    ).toBeEnabled()
    await expect(
      page.getByRole('button', { name: 'Move Company' })
    ).toHaveCount(1)
    await page.keyboard.press('Escape')
    await settle(page)

    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(headCell(page, 'Tags')).toHaveCount(0)

    // Another list keeps its own layout.
    await page.goto('/people')
    await page.waitForLoadState('networkidle')
    await expect(columnsButton(page)).toHaveAccessibleName('Columns')

    await page.goto('/companies')
    await page.waitForLoadState('networkidle')
    await resetList(page)
    await expect(headCell(page, 'Tags')).toHaveCount(1)
    await page.reload()
    await expect(headCell(page, 'Tags')).toHaveCount(1)
  })

  test('the first column resizes like the rest', async ({ page }) => {
    const head = headCell(page, 'Company')
    const before = (await head.boundingBox())!
    await head.locator('[role=separator]').focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(async () => Math.round((await head.boundingBox())!.width))
      .toBe(Math.round(before.width + 32))
    // Its left edge stays put.
    expect(Math.round((await head.boundingBox())!.x)).toBe(Math.round(before.x))
    await settle(page)
    await resetList(page)
  })

  test('a list and its archive keep their own layouts', async ({ page }) => {
    await page.goto('/submissions')
    await page.waitForLoadState('networkidle')
    await resetList(page)
    await page.goto('/submissions/archive')
    await page.waitForLoadState('networkidle')
    await resetList(page)
    const archiveHeads = await headLabels(page)

    await page.goto('/submissions')
    await page.waitForLoadState('networkidle')
    const first = (await headLabels(page)).find(
      label => label && !['Received', 'Contact'].includes(label)
    )!
    await openMenu(page)
    await page.getByRole('checkbox', { name: first, exact: true }).click()
    await page.keyboard.press('Escape')
    await settle(page)

    await page.goto('/submissions/archive')
    await page.waitForLoadState('networkidle')
    expect(await headLabels(page)).toEqual(archiveHeads)

    await page.goto('/submissions')
    await page.waitForLoadState('networkidle')
    await resetList(page)
  })

  test('dragging a header edge resizes and saves; double-click resets', async ({
    page,
  }) => {
    const head = headCell(page, 'Tags')
    const before = (await head.boundingBox())!.width
    const leftBefore = (await head.boundingBox())!.x
    const edge = head.locator('[role=separator]')
    const box = (await edge.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 40, y, { steps: 4 })
    await page.mouse.move(x + 80, y, { steps: 4 })
    await page.mouse.up()
    await expect
      .poll(async () => Math.round((await head.boundingBox())!.width))
      .toBeGreaterThanOrEqual(Math.round(before + 70))
    // The edge stays under the pointer and the left side doesn't move: the
    // spare room is taken from the empty column at the end.
    const after = (await head.boundingBox())!
    expect(Math.abs(after.x - leftBefore)).toBeLessThanOrEqual(1)
    expect(Math.abs(after.x + after.width - (x + 80))).toBeLessThanOrEqual(4)
    // A resize doesn't sort the column.
    await expect(page).not.toHaveURL(/sort=tags/)
    await settle(page)

    await page.reload()
    await page.waitForLoadState('networkidle')
    const saved = (await headCell(page, 'Tags').boundingBox())!.width
    expect(saved).toBeGreaterThanOrEqual(before + 70)

    await headCell(page, 'Tags').locator('[role=separator]').dblclick()
    await expect
      .poll(async () =>
        Math.round((await headCell(page, 'Tags').boundingBox())!.width)
      )
      .toBe(Math.round(before))
    await settle(page)
    await page.reload()
    await page.waitForLoadState('networkidle')
    expect(
      Math.round((await headCell(page, 'Tags').boundingBox())!.width)
    ).toBe(Math.round(before))
  })

  test('arrow keys resize a focused edge', async ({ page }) => {
    const head = headCell(page, 'Tags')
    const before = (await head.boundingBox())!.width
    await head.locator('[role=separator]').focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(async () => Math.round((await head.boundingBox())!.width))
      .toBe(Math.round(before + 32))
    await settle(page)
    await resetList(page)
    await expect
      .poll(async () => Math.round((await head.boundingBox())!.width))
      .toBe(Math.round(before))
  })

  test('a column never gets narrower than its label and arrow', async ({
    page,
  }) => {
    const head = headCell(page, 'Tags')
    const before = (await head.boundingBox())!.width
    await head.locator('[role=separator]').focus()
    await page.keyboard.press('Home')
    await expect
      .poll(async () => Math.round((await head.boundingBox())!.width))
      .toBeLessThan(Math.round(before))
    await settle(page)
    // Already at its narrowest: Home again changes nothing.
    const narrowest = Math.round((await head.boundingBox())!.width)
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowLeft')
    await settle(page)
    expect(Math.round((await head.boundingBox())!.width)).toBe(narrowest)
    // The whole label shows: no "…".
    expect(await labelTruncated(head)).toBe(false)
    expect(Math.round((await head.boundingBox())!.width)).toBeGreaterThan(56)
    await head.hover()
    const cell = (await head.boundingBox())!
    const arrow = (await head.locator('svg').boundingBox())!
    // The sort arrow keeps clear of the column edge (the cell's 8px padding).
    expect(arrow.x + arrow.width).toBeLessThanOrEqual(cell.x + cell.width - 6)
    expect(arrow.x).toBeGreaterThanOrEqual(cell.x)
    await settle(page)
    await resetList(page)
  })

  test('the name column takes the spare room until a drag freezes it', async ({
    page,
  }) => {
    const name = headCell(page, 'Company')
    const tags = headCell(page, 'Tags')
    const spare = page.locator('thead th[data-spare-column]')
    // Nothing resized: no spare room after the last column, the name
    // column is wider than its default.
    expect(Math.round((await spare.boundingBox())!.width)).toBe(0)
    const nameBefore = (await name.boundingBox())!
    expect(nameBefore.width).toBeGreaterThan(280)
    const tagsBefore = (await tags.boundingBox())!
    const edge = (await tags.locator('[role=separator]').boundingBox())!
    const x = edge.x + edge.width / 2
    const y = edge.y + edge.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 40, y, { steps: 4 })
    await page.mouse.move(x + 80, y, { steps: 4 })
    await page.mouse.up()
    // Only the dragged edge moved: the name column kept its place and width.
    const nameAfter = (await name.boundingBox())!
    expect(Math.round(nameAfter.x)).toBe(Math.round(nameBefore.x))
    expect(Math.round(nameAfter.width)).toBe(Math.round(nameBefore.width))
    expect(Math.round((await tags.boundingBox())!.x)).toBe(
      Math.round(tagsBefore.x)
    )
    await settle(page)
    await page.reload()
    await page.waitForLoadState('networkidle')
    expect(Math.round((await name.boundingBox())!.width)).toBe(
      Math.round(nameBefore.width)
    )
    await resetList(page)
    await expect
      .poll(async () => Math.round((await spare.boundingBox())!.width))
      .toBe(0)
  })

  test('any column can move first, and the first one is frozen', async ({
    page,
  }) => {
    await openMenu(page)
    await page.getByRole('button', { name: 'Move Tags' }).focus()
    await page.keyboard.press('Space')
    const status = page
      .getByRole('status')
      .filter({ hasText: /^Tags is at position/ })
    await expect(status).toHaveCount(1)
    for (let i = 0; i < 4; i++) {
      if (/position 1 of/.test((await status.textContent()) ?? '')) break
      await page.keyboard.press('ArrowUp')
      await page.waitForTimeout(250)
    }
    await expect(status).toHaveText(/position 1 of/)
    await page.keyboard.press('Space')
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await headLabels(page))[0]).toBe('Tags')
    const sticky = async (label: string) =>
      headCell(page, label).evaluate(el => getComputedStyle(el).position)
    expect(await sticky('Tags')).toBe('sticky')
    expect(await sticky('Company')).not.toBe('sticky')
    await settle(page)
    await resetList(page)
  })

  test('moving a column in the menu reorders the table', async ({ page }) => {
    const start = await headLabels(page)
    expect(start.indexOf('Tags')).toBeLessThan(start.indexOf('People'))

    await openMenu(page)
    // Keyboard drag: space picks the row up, arrows move it, space drops it.
    const grip = page.getByRole('button', { name: 'Move Tags' })
    await grip.focus()
    await page.keyboard.press('Space')
    // The pick-up and each step are read aloud by column name; wait for each
    // before the next key.
    await expect(
      page.getByRole('status').filter({ hasText: 'Tags is at position' })
    ).toHaveCount(1)
    // Down until Tags is fifth (after Company, Billing type, Hours and
    // People);
    // a key pressed before the row has settled can be dropped, so press
    // again rather than count presses.
    const status = page
      .getByRole('status')
      .filter({ hasText: /^Tags is at position/ })
    for (let i = 0; i < 8; i++) {
      if (/position 5 of/.test((await status.textContent()) ?? '')) break
      await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(250)
    }
    await expect(status).toHaveText(/position 5 of/)
    await page.keyboard.press('Space')
    await expect
      .poll(async () => {
        const labels = await headLabels(page)
        return labels.indexOf('Tags') > labels.indexOf('People')
      })
      .toBe(true)
    await page.keyboard.press('Escape')
    await settle(page)
    await page.reload()
    await page.waitForLoadState('networkidle')
    const saved = await headLabels(page)
    expect(saved.indexOf('Tags')).toBeGreaterThan(saved.indexOf('People'))

    await resetList(page)
    expect(await headLabels(page)).toEqual(start)
  })
})

test('a first column that does not stretch resizes and keeps its width', async ({
  page,
}) => {
  await page.goto('/hour-blocks')
  await page.waitForLoadState('networkidle')
  await resetList(page)
  const head = headCell(page, 'Hours purchased')
  const before = (await head.boundingBox())!.width
  await head.locator('[role=separator]').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect
    .poll(async () => Math.round((await head.boundingBox())!.width))
    .toBe(Math.round(before + 32))
  await settle(page)
  await page.reload()
  await page.waitForLoadState('networkidle')
  expect(Math.round((await head.boundingBox())!.width)).toBe(
    Math.round(before + 32)
  )
  await resetList(page)
  await expect
    .poll(async () => Math.round((await head.boundingBox())!.width))
    .toBe(Math.round(before))
})

test('the select box and first column stay put when a list scrolls sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await page.goto('/companies')
  await page.waitForLoadState('networkidle')
  const table = page.locator('table[data-list-table]')
  const box = page.locator('[data-slot=table-container]').first()
  const name = headCell(page, 'Company')
  const tags = headCell(page, 'Tags')
  const select = page.locator('[data-slot=table-select-head]').first()
  const firstRowName = page.locator('tbody tr').first().locator('td').nth(1)
  const before = {
    select: (await select.boundingBox())!.x,
    name: (await name.boundingBox())!.x,
    row: (await firstRowName.boundingBox())!.x,
    tags: (await tags.boundingBox())!.x,
  }
  await expect(table).toHaveAttribute('data-freeze', '')
  await expect(table).not.toHaveAttribute('data-scrolled')
  await box.evaluate(el => el.scrollTo({ left: 200 }))
  await expect(table).toHaveAttribute('data-scrolled', '')
  expect(Math.round((await select.boundingBox())!.x)).toBe(
    Math.round(before.select)
  )
  expect(Math.round((await name.boundingBox())!.x)).toBe(
    Math.round(before.name)
  )
  expect(Math.round((await firstRowName.boundingBox())!.x)).toBe(
    Math.round(before.row)
  )
  // The rest slid under them.
  expect((await tags.boundingBox())!.x).toBeLessThan(before.tags - 150)
  // Opaque, so scrolled cells don't show through.
  expect(
    await name.evaluate(el => getComputedStyle(el).backgroundColor)
  ).not.toBe('rgba(0, 0, 0, 0)')
  await box.evaluate(el => el.scrollTo({ left: 0 }))
  await expect(table).not.toHaveAttribute('data-scrolled')

  // A first column wider than half the list isn't frozen, so it can't
  // hide the rest.
  await name.locator('[role=separator]').focus()
  await page.keyboard.press('End')
  await expect(table).not.toHaveAttribute('data-freeze')
  expect(await name.evaluate(el => getComputedStyle(el).position)).not.toBe(
    'sticky'
  )
  await settle(page)
  await resetList(page)
  await expect(table).toHaveAttribute('data-freeze', '')
})

test('a narrow header keeps its ? clear of the arrow and the edge', async ({
  page,
}) => {
  await page.goto('/managed-services/harbor-pine')
  const head = headCell(page, 'Gaps')
  await expect(head).toHaveCount(1)
  await head.locator('[role=separator]').focus()
  const before = (await head.boundingBox())!.width
  await page.keyboard.press('Home')
  await expect
    .poll(async () => Math.round((await head.boundingBox())!.width))
    .toBeLessThan(Math.round(before))
  await page.waitForLoadState('networkidle')
  expect(await labelTruncated(head)).toBe(false)
  await head.hover()
  const cell = (await head.boundingBox())!
  const help = (await head
    .getByRole('button', { name: 'About Gaps' })
    .boundingBox())!
  const arrow = (await head.locator('button svg').first().boundingBox())!
  // Clear of the resize edge (the cell's right 8px) and of the sort arrow.
  expect(help.x + help.width).toBeLessThanOrEqual(cell.x + cell.width - 8)
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(help.x)
  await head.locator('[role=separator]').dblclick()
  await page.waitForLoadState('networkidle')
})

test('a Reset made while a save is out waits for it, so it lasts', async ({
  page,
}) => {
  await page.goto('/companies')
  await page.waitForLoadState('networkidle')
  await resetList(page)
  // Hold the first save at the server; note when each starts and ends.
  const log: string[] = []
  let first = true
  await page.route('**/api/list-views', async route => {
    const body = route.request().postData() ?? ''
    const name = body.includes('"settings":null') ? 'reset' : 'hide'
    log.push(`start ${name}`)
    if (first) {
      first = false
      await new Promise(resolve => setTimeout(resolve, 2500))
    }
    const response = await route.fetch()
    log.push(`end ${name}`)
    await route.fulfill({ response })
  })

  await openMenu(page)
  await page.getByRole('checkbox', { name: 'Tags', exact: true }).click()
  await expect.poll(() => log.join()).toBe('start hide')
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.keyboard.press('Escape')
  await expect
    .poll(() => log.join(), { timeout: 10_000 })
    .toBe('start hide,end hide,start reset,end reset')

  await page.unroute('**/api/list-views')
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(headCell(page, 'Tags')).toHaveCount(1)
  await expect(columnsButton(page)).toHaveAccessibleName('Columns, 2 hidden')
})

/** Whether a header's label ends in "…" (its text is wider than its box). */
async function labelTruncated(head: Locator) {
  return head
    .locator('[data-column-label]')
    .evaluate(el => el.scrollWidth > el.clientWidth)
}

/** Every full-width row (group headings, empty states) spans every head. */
async function expectSpansMatch(page: Page) {
  const tables = page.locator('table:has(thead)')
  for (let t = 0; t < (await tables.count()); t++) {
    const table = tables.nth(t)
    const heads = await table.locator('thead th').count()
    const spans = await table
      .locator('tbody td[colspan]')
      .evaluateAll(cells => cells.map(cell => cell.getAttribute('colspan')))
    for (const span of spans) expect(Number(span)).toBe(heads)
  }
}

for (const path of [
  '/companies',
  '/companies/archive',
  '/people',
  '/projects',
  '/invoices',
  '/time-logs',
  '/hour-blocks',
  '/hour-blocks/archive',
  '/submissions',
  '/submissions/archive',
  '/people/archive',
  '/projects/archive',
  '/invoices/archive',
  '/leads/archive',
  '/feedback',
]) {
  test(`full-width rows span the shown columns on ${path}`, async ({
    page,
  }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expectSpansMatch(page)
    await page.goto(`${path}?q=zzzz-nothing-matches`)
    await page.waitForLoadState('networkidle')
    await expectSpansMatch(page)
  })
}
