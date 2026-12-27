import { expect, test } from '@playwright/test'

const entry = {
  id: 3,
  choreId: 42,
  completedBy: 1,
  assignedTo: 1,
  performedAt: '2026-05-12T11:09:42.470Z',
  dueDate: '2026-05-12T11:00:29.100Z',
  status: 1,
  notes:
    '<p>Watered the <strong>herbs</strong>.</p><p>Trimmed the basil.</p><p>Repotted the mint.</p><p>Check the <a href="https://example.com">watering guide</a>.</p>',
}

test.beforeEach(async ({ page }) => {
  let current = entry
  await page.route('**/api/v1/chores/**', async route => {
    const request = route.request()
    if (request.method() === 'PUT')
      current = { ...current, ...request.postDataJSON() }
    await route.fulfill({ json: { res: [current] } })
  })
})

for (const path of ['/chores/42/history', '/activities', '/card']) {
  test(`notes expand independently of the entry at ${path}`, async ({
    page,
  }) => {
    await page.goto('/e2e/fixtures/history.html?path=' + path)
    await page.getByRole('button', { name: 'Show more' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(
      page.getByRole('link', { name: 'watering guide' }),
    ).toBeInViewport()
    await page.getByRole('button', { name: 'Show less' }).click()
    await expect(
      page.getByRole('button', { name: 'Show more' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })
}

const openEditor = async (page, path = '/chores/42/history') => {
  await page.goto('/e2e/fixtures/history.html?path=' + path)
  await page
    .getByRole('button', {
      name: path === '/activities' ? /Water the plants/ : /Completed/,
    })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Show more' }).click()
  await expect(dialog.getByRole('link')).toBeInViewport()
  await dialog.getByRole('button', { name: 'Edit Entry' }).click()
  await expect(
    dialog.getByRole('textbox', { name: 'Note', exact: true }),
  ).toBeVisible()
  return dialog
}

for (const path of ['/chores/42/history', '/activities']) {
  test(`editing at ${path} keeps formatting, exact dates and refreshes the list`, async ({
    page,
  }) => {
    const dialog = await openEditor(page, path)
    const field = dialog.getByRole('textbox', { name: 'Note', exact: true })
    const save = dialog.getByRole('button', { name: 'Save' })
    await expect(save).toBeDisabled()
    await expect(field.locator('strong')).toHaveText('herbs')
    await field.press('Control+Home')
    await page.keyboard.type('Today: ')
    const request = page.waitForRequest(
      r => r.method() === 'PUT' && r.url().endsWith('/chores/42/history/3'),
    )
    await save.click()
    const data = (await request).postDataJSON()
    expect(data.performedAt).toBe(entry.performedAt)
    expect(data.dueDate).toBe(entry.dueDate)
    expect(data.notes).toContain('<strong>herbs</strong>')
    expect(data.notes).toContain('href="https://example.com"')
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByText('Today: Watered', { exact: false }),
    ).toBeVisible()
  })
}

test('a failed save keeps the draft open for retry', async ({ page }) => {
  await page.route(
    '**/chores/42/history/3',
    route => route.fulfill({ status: 400, json: {} }),
    { times: 1 },
  )
  const dialog = await openEditor(page)
  const field = dialog.getByRole('textbox', { name: 'Note', exact: true })
  await field.fill('Watered all three plants')
  const save = dialog.getByRole('button', { name: 'Save' })
  await save.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(field).toHaveText('Watered all three plants')
  await save.click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Watered all three plants')).toBeVisible()
})

test('cancel discards the draft and date edits leave the original note intact', async ({
  page,
}) => {
  const dialog = await openEditor(page)
  const field = dialog.getByRole('textbox', { name: 'Note', exact: true })
  await field.fill('Do not save')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: /Completed/ }).click()
  await dialog.getByRole('button', { name: 'Edit Entry' }).click()
  await expect(field.locator('strong')).toHaveText('herbs')
  await dialog.getByLabel('Due Date').fill('')
  const request = page.waitForRequest(r => r.method() === 'PUT')
  await dialog.getByRole('button', { name: 'Save' }).click()
  expect((await request).postDataJSON()).toEqual({
    dueDate: null,
    performedAt: entry.performedAt,
    notes: entry.notes,
  })
})
