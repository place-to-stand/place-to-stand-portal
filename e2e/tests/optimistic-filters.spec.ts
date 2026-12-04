import { expect, test, type Page } from '@playwright/test'

/**
 * Every list filter shows a pick at once (optimistic), however slow the
 * server is, and the boards that hold all their records (Leads, a project's
 * board) filter by person without asking the server at all. Read-only.
 */

// Wide enough that every bar keeps its filters inline (no Filters sheet).
test.use({ viewport: { width: 1920, height: 1000 } })

// Long enough that a control waiting on the server would visibly fail the
// short "at once" timeouts below.
const SERVER_DELAY_MS = 4000
const AT_ONCE = { timeout: 1000 }

/**
 * Holds every page-data (RSC) request for `SERVER_DELAY_MS`, so anything the
 * screen shows before then came from the browser. Returns how many page
 * loads (not prefetches) were asked for since.
 */
async function holdServer(page: Page) {
  let loads = 0
  await page.route('**/*', async route => {
    const headers = route.request().headers()
    if (headers['rsc'] === '1') {
      if (!headers['next-router-prefetch']) loads += 1
      await new Promise(resolve => setTimeout(resolve, SERVER_DELAY_MS))
    }
    await route.fallback()
  })
  return () => loads
}

async function pick(page: Page, field: string, option: string) {
  await page.getByRole('combobox', { name: field }).click()
  await page.getByRole('option', { name: option }).click()
}

test('the Leads person filter shows at once and never reloads the page', async ({
  page,
}) => {
  await page.goto('/leads')
  await page.waitForLoadState('networkidle')
  const person = page.getByRole('combobox', { name: 'Person' })
  await expect(person).toContainText('Ada Lovelace')
  const loads = await holdServer(page)

  await pick(page, 'Person', 'All leads')
  await expect(person).toContainText('All leads', AT_ONCE)
  await expect(page).toHaveURL(/assignee=all/, AT_ONCE)

  await pick(page, 'Person', 'Grace Hopper')
  await expect(person).toContainText('Grace Hopper', AT_ONCE)
  // Every card left is Grace's (the board filtered in the browser).
  await expect(
    page.getByText('No leads match the current filters.')
  ).toHaveCount(0)

  // Reset goes back to the viewer's own leads, also at once.
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(person).toContainText('Ada Lovelace', AT_ONCE)
  await expect(page).toHaveURL(/\/leads$/, AT_ONCE)
  await expect(page.getByRole('button', { name: 'Reset' })).toHaveCount(0)

  expect(loads()).toBe(0)
})

test('a lead link for "me" still shows the viewer\'s leads', async ({
  page,
}) => {
  await page.goto('/leads?assignee=me')
  await expect(page.getByRole('combobox', { name: 'Person' })).toContainText(
    'Ada Lovelace'
  )
})

test('the My tasks person filter shows the pick before the board loads', async ({
  page,
}) => {
  await page.goto('/my/tasks/board')
  await page.waitForLoadState('networkidle')
  const person = page.getByRole('combobox', { name: 'Person' })
  await expect(person).toContainText('Ada Lovelace')
  const loads = await holdServer(page)

  await pick(page, 'Person', 'Grace Hopper')
  await expect(person).toContainText('Grace Hopper', AT_ONCE)
  // The board is still loading Grace's tasks behind the pick.
  await expect(
    page.locator('[data-slot=filter-bar] [data-slot=refresh-spinner]')
  ).toBeVisible()
  expect(loads()).toBeGreaterThan(0)

  // Once it lands the pick stays, now applied.
  await expect(page).toHaveURL(/assignee=/, { timeout: 15_000 })
  await expect(
    page.locator('[data-slot=filter-bar] [data-slot=refresh-spinner]')
  ).toHaveCount(0, {
    timeout: 15_000,
  })
  await expect(person).toContainText('Grace Hopper')

  // Reset shows the viewer again before the board reloads.
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(person).toContainText('Ada Lovelace', AT_ONCE)
  await expect(page.getByRole('button', { name: 'Reset' })).toHaveCount(
    0,
    AT_ONCE
  )
})

test('time log filters and Reset show at once', async ({ page }) => {
  await page.goto('/time-logs')
  await page.waitForLoadState('networkidle')
  await holdServer(page)

  // Whoever logged time first in the list (the options are people with logs).
  const person = page.getByRole('combobox', { name: 'Person' })
  await person.click()
  const option = page.getByRole('option').first()
  // The row's text is the avatar's initials, then the name.
  const name = (await option.innerText()).trim().split('\n').at(-1) ?? ''
  await option.click()
  await expect(person).toContainText(name, AT_ONCE)

  // The date range picks a preset at once too.
  const range = page.getByRole('button', { name: /^Date range/ })
  await range.click()
  await page.getByRole('button', { name: 'Year to date', exact: true }).click()
  await expect(range).toContainText('Year to date', AT_ONCE)

  // Wait for both to land, then Reset clears both at once.
  await expect(page).toHaveURL(/personId=.*from=|from=.*personId=/, {
    timeout: 20_000,
  })
  await expect(
    page.locator('[data-slot=filter-bar] [data-slot=refresh-spinner]')
  ).toHaveCount(0, {
    timeout: 20_000,
  })
  await expect(person).toContainText(name)
  await expect(range).toContainText('Year to date')

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(person).toContainText('Everyone', AT_ONCE)
  await expect(range).toContainText('All time', AT_ONCE)
  await expect(page.getByRole('button', { name: 'Reset' })).toHaveCount(
    0,
    AT_ONCE
  )
  await expect(page).toHaveURL(/\/time-logs$/, { timeout: 15_000 })
})

test('a plain filter and the search clear at once on Reset', async ({
  page,
}) => {
  await page.goto('/hour-blocks?q=zz&invoice=none')
  await page.waitForLoadState('networkidle')
  await holdServer(page)
  const search = page.getByRole('searchbox')
  await expect(search).toHaveValue('zz')

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(search).toHaveValue('', AT_ONCE)
  await expect(
    page.getByRole('combobox', { name: 'Any invoice' })
  ).toContainText('Any invoice', AT_ONCE)
  await expect(page).toHaveURL(/\/hour-blocks$/, { timeout: 15_000 })
  // The emptied box doesn't send a second search once the list lands.
  await expect(search).toHaveValue('')
})

test('quick My tasks picks keep each other, and a pick after Reset keeps the Reset', async ({
  page,
}) => {
  await page.goto('/my/tasks/board')
  await page.waitForLoadState('networkidle')
  await holdServer(page)
  const person = page.getByRole('combobox', { name: 'Person' })
  const client = page.getByRole('combobox', { name: 'Client scope' })

  // Person, then client, before either loads: both land.
  await pick(page, 'Person', 'Grace Hopper')
  await pick(page, 'Client scope', 'Fieldnote Bikes')
  await expect(person).toContainText('Grace Hopper', AT_ONCE)
  await expect(client).toContainText('Fieldnote Bikes', AT_ONCE)
  await expect(page).toHaveURL(/assignee=.*companyId=|companyId=.*assignee=/, {
    timeout: 20_000,
  })
  await expect(
    page.locator('[data-slot=filter-bar] [data-slot=refresh-spinner]')
  ).toHaveCount(0, { timeout: 20_000 })
  await expect(person).toContainText('Grace Hopper')
  await expect(client).toContainText('Fieldnote Bikes')

  // Reset, then pick the same person again before it loads: the client
  // stays reset and the person pick shows.
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(client).toContainText('All clients', AT_ONCE)
  await pick(page, 'Person', 'Grace Hopper')
  await expect(person).toContainText('Grace Hopper', AT_ONCE)
  await expect(client).toContainText('All clients', AT_ONCE)
  await expect(page).toHaveURL(/assignee=/, { timeout: 20_000 })
  await expect(page).not.toHaveURL(/companyId=/)
  await expect(
    page.locator('[data-slot=filter-bar] [data-slot=refresh-spinner]')
  ).toHaveCount(0, { timeout: 20_000 })
  await expect(person).toContainText('Grace Hopper')
  await expect(client).toContainText('All clients')
})

test('a pick before Reset gives way to it; text typed during Reset is kept', async ({
  page,
}) => {
  await page.goto('/hour-blocks?q=zz')
  await page.waitForLoadState('networkidle')
  await holdServer(page)
  const invoice = page.getByRole('combobox', { name: 'Any invoice' })
  const search = page.getByRole('searchbox')

  // A pick, then Reset before it lands: Reset is newer, so it shows.
  await invoice.click()
  await page.getByRole('option').first().click()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(invoice).toContainText('Any invoice', AT_ONCE)
  await expect(search).toHaveValue('', AT_ONCE)

  // Typing while the reset loads survives it and is searched once it lands.
  await search.fill('qq')
  await expect(page).toHaveURL(/q=qq/, { timeout: 20_000 })
  await expect(search).toHaveValue('qq')
  await expect(page).not.toHaveURL(/invoice=/)
})

test('a search typed while a My tasks pick loads keeps the pick', async ({
  page,
}) => {
  await page.goto('/my/tasks/board')
  await page.waitForLoadState('networkidle')
  await holdServer(page)
  const client = page.getByRole('combobox', { name: 'Client scope' })

  await pick(page, 'Client scope', 'Fieldnote Bikes')
  await page.getByRole('searchbox').fill('a')
  await expect(client).toContainText('Fieldnote Bikes', AT_ONCE)
  // The pick's load still runs: the board lands on the client, searched.
  await expect(page).toHaveURL(/companyId=.*q=a|q=a.*companyId=/, {
    timeout: 20_000,
  })
  await expect(
    page.locator('[data-slot=filter-bar] [data-slot=refresh-spinner]')
  ).toHaveCount(0, { timeout: 20_000 })
  await expect(client).toContainText('Fieldnote Bikes')
  await expect(page.locator('main')).not.toContainText('Harbor & Pine Coffee')
})
