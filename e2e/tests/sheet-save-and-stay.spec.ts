import { execFileSync } from 'node:child_process'

import { expect, test, type Locator, type Page } from '@playwright/test'

import { archiveFromSheetMenu } from './helpers'

/**
 * Save (keep open), ⇧⌘S: every sheet saves and stays open. A create sheet
 * turns into the new record's sheet (the URL's `new` becomes its id); an
 * edit sheet re-baselines, so a second keep-open save goes through (no
 * "someone else saved" refusal) and closing asks nothing.
 * Runs only with E2E_WRITES=1, against a throwaway database with a client
 * company and one of its projects (the seed's "Harbor & Pine Coffee").
 */
test.skip(!process.env.E2E_WRITES, 'set E2E_WRITES=1 on a throwaway database')

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const CLIENT = process.env.E2E_CLIENT_NAME ?? 'Harbor & Pine Coffee'
const DB =
  process.env.E2E_DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres'

/**
 * The open sheet. Not `getByRole('dialog')`: a picker's popup is a dialog too,
 * and one still closing after a pick would make that match two.
 */
const sheetOf = (page: Page) => page.locator('[data-slot="sheet-content"]')

const keepOpenButton = (sheet: Locator) =>
  sheet.getByRole('button', { name: /^(Save|Create) and keep open/ })

/**
 * Saves with the button and checks the sheet stayed: the button reads
 * "Saved" and no success toast shows (the sheet itself is the result).
 */
async function keepOpen(page: Page, sheet: Locator, toast: RegExp) {
  await keepOpenButton(sheet).click()
  await expect(keepOpenButton(sheet)).toHaveText('Saved')
  await expect(sheet).toBeVisible()
  await expect(keepOpenButton(sheet)).toBeEnabled()
  await expect(page.getByText(toast)).toHaveCount(0)
}

/** The create sheet became the record's edit sheet: returns its id. */
async function expectBecameRecord(page: Page, sheet: Locator, param: string) {
  await expect(page).toHaveURL(new RegExp(`[?&]${param}=${UUID}`))
  await expect(
    sheet.getByRole('button', { name: /^Save and close/ })
  ).toBeVisible()
  const id = new URL(page.url()).searchParams.get(param)
  expect(id).toMatch(new RegExp(`^${UUID}$`))
  return id as string
}

/** Closing right after a keep-open save asks nothing: nothing is unsaved. */
async function closeClean(page: Page, sheet: Locator) {
  await sheet.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(sheet).toBeHidden()
}

async function pickOption(
  page: Page,
  combobox: Locator,
  name: string | RegExp
) {
  await combobox.click()
  await page.getByRole('option', { name }).first().click()
}

/**
 * Archives from the sheet's menu and checks the page stays where it was,
 * closed: it must not land on the Archive tab with the sheet open again.
 * The sheet closes before the request goes out, so this waits for the
 * result toast before checking where the page ended up.
 */
async function archiveStaysClosed(
  page: Page,
  sheet: Locator,
  toast: string,
  url: RegExp
) {
  await archiveFromSheetMenu(sheet)
  await expect(sheet).toBeHidden()
  await expect(
    page.locator('div[aria-live=polite]', { hasText: toast })
  ).not.toHaveCount(0)
  await expect(page).toHaveURL(url)
  await expect(sheetOf(page)).toHaveCount(0)
}

test('company: create, then two keep-open edits, then close clean', async ({
  page,
}) => {
  const name = `E2E stay company ${Date.now()}`
  await page.goto('/companies?company=new')
  const sheet = sheetOf(page)
  await sheet.getByPlaceholder('Acme Inc.').fill(name)
  await keepOpen(page, sheet, /Company created/)
  const id = await expectBecameRecord(page, sheet, 'company')
  await expect(sheet.getByRole('heading', { name })).toBeVisible()

  await sheet.getByPlaceholder('acme.com').fill('stay-one.example')
  await keepOpen(page, sheet, /Company saved/)
  await sheet.getByPlaceholder('acme.com').fill('stay-two.example')
  // The keyboard shortcut does the same as the button.
  await page.keyboard.press('ControlOrMeta+Shift+S')
  await expect(keepOpenButton(sheet)).toHaveText('Saved')
  await expect(sheet).toBeVisible()
  await expect(keepOpenButton(sheet)).toBeEnabled()
  await expect(
    sheet.getByText(/saved since you opened|newer save/i)
  ).toHaveCount(0)
  await closeClean(page, sheet)

  await page.goto(`/companies?company=${id}`)
  const reopened = sheetOf(page)
  await expect(reopened.getByPlaceholder('acme.com')).toHaveValue(/stay-two/)
  await archiveStaysClosed(page, reopened, 'Company archived', /\/companies$/)
})

test('person: create, then two keep-open edits, then close clean', async ({
  page,
}) => {
  const stamp = Date.now()
  await page.goto('/people?contact=new')
  const sheet = sheetOf(page)
  await sheet.getByPlaceholder('John Doe').fill(`E2E stay person ${stamp}`)
  await sheet
    .getByPlaceholder('contact@example.com')
    .fill(`e2e-stay-${stamp}@local.test`)
  await keepOpen(page, sheet, /Person created|created/i)
  const id = await expectBecameRecord(page, sheet, 'contact')

  await sheet.getByPlaceholder('(555) 123-4567').fill('555 010 0001')
  await keepOpen(page, sheet, /Person saved|saved/i)
  await sheet.getByPlaceholder('(555) 123-4567').fill('555 010 0002')
  await keepOpen(page, sheet, /Person saved|saved/i)
  await closeClean(page, sheet)

  await page.goto(`/people?contact=${id}`)
  const reopened = sheetOf(page)
  await expect(reopened.getByPlaceholder('(555) 123-4567')).toHaveValue(/0002/)
  await archiveStaysClosed(page, reopened, 'Person archived', /\/people$/)
})

test('task: create, then two keep-open edits, then close clean', async ({
  page,
}) => {
  const title = `E2E stay task ${Date.now()}`
  await page.goto('/my/tasks?task=new')
  const sheet = sheetOf(page)
  await sheet.getByLabel('Title').fill(title)
  await pickOption(
    page,
    sheet.getByRole('combobox', { name: 'Project or Lead' }),
    /Online store/
  )
  await keepOpen(page, sheet, /Task created/)
  const id = await expectBecameRecord(page, sheet, 'task')

  await sheet.getByLabel('Title').fill(`${title} one`)
  await keepOpen(page, sheet, /Task saved|Task updated/)
  await sheet.getByLabel('Title').fill(`${title} two`)
  await keepOpen(page, sheet, /Task saved|Task updated/)
  await closeClean(page, sheet)

  await page.goto(`/my/tasks?task=${id}`)
  const reopened = sheetOf(page)
  await expect(reopened.getByLabel('Title')).toHaveValue(`${title} two`)
  await archiveStaysClosed(
    page,
    reopened,
    'Task archived',
    /\/my\/tasks\/board$/
  )
})

test('lead: create, then two keep-open edits, then close clean', async ({
  page,
}) => {
  await page.goto('/leads?lead=new')
  const sheet = sheetOf(page)
  await sheet.getByRole('combobox', { name: 'Person' }).click()
  await page
    .getByRole('option')
    .filter({ hasNotText: /^Create/ })
    .first()
    .click()
  await keepOpen(page, sheet, /Lead created/)
  const id = await expectBecameRecord(page, sheet, 'lead')

  await sheet.getByRole('combobox', { name: 'Source' }).click()
  await page
    .getByRole('option')
    .filter({ hasNotText: 'Not set' })
    .first()
    .click()
  await sheet.getByRole('textbox', { name: 'Source info' }).fill('first')
  await keepOpen(page, sheet, /Lead saved/)
  await sheet.getByRole('textbox', { name: 'Source info' }).fill('second')
  await keepOpen(page, sheet, /Lead saved/)
  await closeClean(page, sheet)

  await page.goto(`/leads?lead=${id}`)
  const reopened = sheetOf(page)
  await expect(
    reopened.getByRole('textbox', { name: 'Source info' })
  ).toHaveValue('second')
  await archiveStaysClosed(page, reopened, 'Lead archived', /\/leads$/)
})

test('project: create, then two keep-open edits, then close clean', async ({
  page,
}) => {
  const name = `E2E stay project ${Date.now()}`
  await page.goto('/projects?project=new')
  const sheet = sheetOf(page)
  await sheet.getByRole('textbox', { name: 'Name' }).fill(name)
  await pickOption(
    page,
    sheet.getByRole('combobox', { name: 'Client' }),
    CLIENT
  )
  await keepOpen(page, sheet, /Project created/)
  const id = await expectBecameRecord(page, sheet, 'project')

  await sheet.getByRole('textbox', { name: 'Name' }).fill(`${name} one`)
  await keepOpen(page, sheet, /Project saved/)
  await sheet.getByRole('textbox', { name: 'Name' }).fill(`${name} two`)
  await keepOpen(page, sheet, /Project saved/)
  await closeClean(page, sheet)

  await page.goto(`/projects?project=${id}`)
  const reopened = sheetOf(page)
  await expect(reopened.getByRole('textbox', { name: 'Name' })).toHaveValue(
    `${name} two`
  )
  await archiveStaysClosed(page, reopened, 'Project archived', /\/projects$/)
})

test('hour block: create, then two keep-open edits, then close clean', async ({
  page,
}) => {
  await page.goto('/hour-blocks?hour-block=new')
  const sheet = sheetOf(page)
  await pickOption(
    page,
    sheet.getByRole('combobox', { name: 'Client' }),
    CLIENT
  )
  const hours = sheet.getByRole('spinbutton', { name: 'Hours purchased' })
  await hours.fill('7')
  await keepOpen(page, sheet, /Hour block created/)
  const id = await expectBecameRecord(page, sheet, 'hour-block')

  await hours.fill('8')
  await keepOpen(page, sheet, /Hour block saved|Hour block updated/)
  await hours.fill('9')
  await keepOpen(page, sheet, /Hour block saved|Hour block updated/)
  await closeClean(page, sheet)

  await page.goto(`/hour-blocks?hour-block=${id}`)
  const reopened = sheetOf(page)
  await expect(
    reopened.getByRole('spinbutton', { name: 'Hours purchased' })
  ).toHaveValue('9')
  await archiveStaysClosed(
    page,
    reopened,
    'Hour block archived',
    /\/hour-blocks$/
  )
})

test('invoice: a keep-open save never adds its new lines twice', async ({
  page,
}) => {
  await page.goto('/invoices?invoice=new')
  const sheet = sheetOf(page)
  await pickOption(
    page,
    sheet.getByRole('combobox', { name: 'Client' }),
    CLIENT
  )
  const qty = sheet.getByRole('spinbutton', { name: 'Qty' })
  await expect(qty).toHaveCount(1)
  await keepOpen(page, sheet, /Invoice created/)
  const id = await expectBecameRecord(page, sheet, 'invoice')
  await expect(qty).toHaveCount(1)

  // A new line, saved twice: it must stay one line.
  await sheet.getByRole('button', { name: 'Add line item' }).first().click()
  await expect(qty).toHaveCount(2)
  await pickOption(
    page,
    sheet.getByRole('combobox', { name: 'Item type' }).last(),
    'Development Hours'
  )
  await qty.last().fill('3')
  await keepOpen(page, sheet, /Invoice saved/)
  await expect(qty).toHaveCount(2)
  await keepOpen(page, sheet, /Invoice saved/)
  await closeClean(page, sheet)

  await page.goto(`/invoices?invoice=${id}`)
  const reopened = sheetOf(page)
  const reopenedQty = reopened.getByRole('spinbutton', { name: 'Qty' })
  await expect(reopenedQty).toHaveCount(2)
  await expect(reopenedQty.last()).toHaveValue('3')
  await archiveStaysClosed(page, reopened, 'Invoice archived', /\/invoices$/)
})

test('submission: restore and archive from the sheet stay on their tab, closed', async ({
  page,
}) => {
  // Sender 004 is seeded archived; this puts it back where it started.
  const id = execFileSync('psql', [
    DB,
    '-Atc',
    "select id from form_submissions where contact_name = 'Sender 004'",
  ])
    .toString()
    .trim()

  try {
    await page.goto(`/submissions/archive?submission=${id}`)
    const sheet = sheetOf(page)
    await sheet.getByRole('button', { name: 'Restore' }).click()
    await expect(sheet).toBeHidden()
    // Restore shows no toast: the row leaving the list is the result.
    await expect(page.getByRole('cell', { name: 'Sender 004' })).toHaveCount(0)
    await expect(page).toHaveURL(/\/submissions\/archive$/)
    await expect(sheetOf(page)).toHaveCount(0)

    await page.goto(`/submissions?submission=${id}`)
    await archiveStaysClosed(
      page,
      sheetOf(page),
      'Submission archived',
      /\/submissions$/
    )
  } finally {
    // Whatever happened above, leave it archived as seeded.
    execFileSync('psql', [
      DB,
      '-c',
      `update form_submissions set deleted_at = coalesce(deleted_at, now()) where id = '${id}'`,
    ])
  }
})
