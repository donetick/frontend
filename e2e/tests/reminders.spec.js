import { expect, test } from '@playwright/test'

const open = async (page, params = {}) => {
  const search = new URLSearchParams({
    ...params,
    templates: JSON.stringify(params.templates ?? [{ unit: 'm', value: 0 }]),
  })
  await page.goto(`/e2e/fixtures/reminders.html?${search}`)
  await expect(page.getByRole('dialog')).toBeVisible()
}
const suggestion = (page, name) =>
  page.getByRole('checkbox', { exact: true, name })
const rows = page =>
  page
    .getByRole('list', { exact: true, includeHidden: true, name: 'Reminders' })
    .locator('> li')
const expectSaved = async (page, templates) => {
  await page.getByRole('button', { exact: true, name: 'Done' }).click()
  await expect
    .poll(async () => JSON.parse(await page.getByTestId('saved').textContent()))
    .toEqual(templates)
}

test('a suggestion is added and taken off with a tap', async ({ page }) => {
  await open(page)
  await suggestion(page, '1 day before').click()
  // In the order they arrive, with the moment they do.
  await expect(rows(page)).toHaveText([
    /1 day before.*Wed 2 Jan, 6:00 PM/,
    /When it's due.*Thu 3 Jan, 6:00 PM/,
  ])
  await suggestion(page, "When it's due").click()
  await expectSaved(page, [{ unit: 'd', value: -1 }])
})

test('a custom one opens to change and never repeats another', async ({
  page,
}) => {
  await open(page)
  await suggestion(page, 'Custom').click()
  const row = page.getByRole('button', { expanded: true })
  await expect(row).toContainText('2 days before')
  await page.getByRole('button', { name: 'Increase' }).click()
  await expect(row).toContainText('3 days before')
  await suggestion(page, 'After').click()
  await expect(row).toContainText('Sun 6 Jan')
  await page.getByRole('spinbutton').fill('1')
  await expect(row).toContainText('1 day after')
  await expect(suggestion(page, '1 day after')).toBeChecked()
  await expectSaved(page, [
    { unit: 'm', value: 0 },
    { unit: 'd', value: 1 },
  ])
})

test('an hour and sixty minutes are saved once', async ({ page }) => {
  await open(page, {
    templates: [
      { unit: 'h', value: -1 },
      { unit: 'm', value: -45 },
    ],
  })
  await page.getByRole('button', { name: /^45 minutes before/ }).click()
  await page.getByRole('spinbutton').fill('60')
  await expect(page.getByText('You already have this reminder.')).toBeVisible()
  await expectSaved(page, [{ unit: 'h', value: -1 }])
})

test('all of them can be taken off', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: "Remove: When it's due" }).click()
  await expect(page.getByText('No reminders')).toBeVisible()
  await expectSaved(page, [])
})

test('says when a task without a time is due', async ({ page }) => {
  await open(page, { due: '2030-01-03T23:59:59' })
  await expect(page.getByText('No time is set')).toContainText('11:59 PM')
})

test('says which ones have passed', async ({ page }) => {
  await open(page, { due: '2020-01-03T18:00:00' })
  await expect(rows(page)).toContainText(['already passed'])
})

test('the free plan keeps to the due date', async ({ page }) => {
  await open(page, { plan: 'free' })
  await suggestion(page, '1 day before').click()
  await expect(rows(page)).toHaveCount(1)
  await expect(
    page
      .getByRole('dialog', { name: 'Upgrade to Plus' })
      .getByText(/Reminders before and after/),
  ).toBeVisible()
})
