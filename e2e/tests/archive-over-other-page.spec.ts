import { execFileSync } from 'node:child_process'

import { expect, test } from '@playwright/test'

import { archiveFromSheetMenu } from './helpers'

/**
 * A sheet opened over a page that doesn't list its records (here Home)
 * archives without leaving that page: the sheet closes, the archive toast
 * (with Undo) stays, and nothing reloads the page. Each test puts the record
 * back. Runs only with E2E_WRITES=1, against a throwaway database.
 */
test.skip(!process.env.E2E_WRITES, 'set E2E_WRITES=1 on a throwaway database')

const DB =
  process.env.E2E_DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const sql = (query: string) =>
  execFileSync('psql', [DB, '-Atc', query]).toString().trim()

const CASES = [
  {
    param: 'task',
    table: 'tasks',
    pick: 'select id from tasks where deleted_at is null and project_id is not null order by created_at limit 1',
    toast: 'Task archived',
  },
  {
    param: 'contact',
    table: 'contacts',
    pick: "select id from contacts where name = 'Person 003'",
    toast: 'Person archived',
  },
  {
    param: 'hour-block',
    table: 'hour_blocks',
    pick: 'select id from hour_blocks where deleted_at is null order by created_at limit 1',
    toast: 'Hour block archived',
  },
  {
    param: 'invoice',
    table: 'invoices',
    pick: "select id from invoices where deleted_at is null and status = 'DRAFT' order by created_at limit 1",
    toast: 'Invoice archived',
  },
  {
    param: 'project',
    table: 'projects',
    pick: 'select id from projects where deleted_at is null order by created_at desc limit 1',
    toast: 'Project archived',
  },
  {
    param: 'submission',
    table: 'form_submissions',
    pick: "select id from form_submissions where contact_name = 'Sender 002'",
    toast: 'Submission archived',
  },
]

for (const { param, table, pick, toast } of CASES) {
  test(`${param}: archive from a sheet over Home stays on Home`, async ({
    page,
  }) => {
    const id = sql(pick)
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    try {
      await page.goto(`/my/home?${param}=${id}`)
      const sheet = page.locator('[data-slot="sheet-content"]')
      await expect(sheet).toBeVisible()
      let loads = 0
      page.on('load', () => loads++)
      await archiveFromSheetMenu(sheet)
      await expect(sheet).toHaveCount(0)
      const result = page.locator('div[aria-live=polite]', { hasText: toast })
      await expect(result).not.toHaveCount(0)
      await expect(page).toHaveURL(/\/my\/home$/)
      // Still there a moment later: a full page load would have wiped it.
      await page.waitForTimeout(1500)
      await expect(result).not.toHaveCount(0)
      expect(loads).toBe(0)
    } finally {
      sql(`update ${table} set deleted_at = null where id = '${id}'`)
    }
  })
}

test('archive with unsaved edits asks to discard them first', async ({
  page,
}) => {
  const id = sql("select id from contacts where name = 'Person 003'")
  try {
    await page.goto(`/people?contact=${id}`)
    const sheet = page.locator('[data-slot="sheet-content"]')
    await sheet.getByPlaceholder('(555) 123-4567').fill('555 010 0099')
    await archiveFromSheetMenu(sheet)
    // Keep editing: nothing is archived and the edit is still there.
    await expect(page.getByText('Discard changes?')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet.getByPlaceholder('(555) 123-4567')).toHaveValue(/0099/)
    expect(
      sql(`select deleted_at is null from contacts where id = '${id}'`)
    ).toBe('t')
    // Discard: the archive goes ahead.
    await archiveFromSheetMenu(sheet)
    await page.getByRole('button', { name: 'Discard' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(
      page.locator('div[aria-live=polite]', { hasText: 'Person archived' })
    ).not.toHaveCount(0)
    await expect(page).toHaveURL(/\/people$/)
  } finally {
    sql(`update contacts set deleted_at = null where id = '${id}'`)
  }
})
