import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Needs a keyboard')
  await page.goto('/e2e/fixtures/click-selection.html')
  await expect(page.getByText('Task 1')).toBeVisible()
})

test('Ctrl+click selects single tasks, a plain click opens', async ({
  page,
}) => {
  const selected = page.getByTestId('selected')
  await page.getByText('Task 1').click()
  await expect(page.getByTestId('opened')).toHaveText('1')

  await page.getByText('Task 2').click({ modifiers: ['Control'] })
  await expect(selected).toHaveText('2')
  await page.getByText('Task 4').click({ modifiers: ['Control'] })
  await expect(selected).toHaveText('2,4')
  await page.getByText('Task 2').click({ modifiers: ['Control'] })
  await expect(selected).toHaveText('4')

  // Selecting is on now, so a plain click adds to it.
  await page.getByText('Task 5').click()
  await expect(selected).toHaveText('4,5')
  await expect(page.getByTestId('opened')).toHaveText('1')
})

test('Shift+click selects everything in between', async ({ page }) => {
  const selected = page.getByTestId('selected')
  await page.getByText('Task 4').click({ modifiers: ['Shift'] })
  await expect(selected).toHaveText('4')
  await page.getByText('Task 2').click({ modifiers: ['Shift'] })
  await expect(selected).toHaveText('2,3,4')
  expect(await page.evaluate(() => window.getSelection().toString())).toBe('')
})

test('Ctrl+click on a button of the task does not press it', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: 'Complete 3' })
    .click({ modifiers: ['Control'] })
  await expect(page.getByTestId('selected')).toHaveText('3')
  await expect(page.getByTestId('completed')).toHaveText('')
})

test('checkboxes match the selection after Shift+click', async ({ page }) => {
  await page.getByText('Task 1').click({ modifiers: ['Control'] })
  await page.getByLabel('Pick 3').click({ modifiers: ['Shift'] })
  await expect(page.getByTestId('selected')).toHaveText('1,2,3')
  for (const id of [1, 2, 3])
    await expect(page.getByLabel(`Pick ${id}`)).toBeChecked()

  // Already selected, so it stays selected.
  await page.getByLabel('Pick 1').click({ modifiers: ['Shift'] })
  await expect(page.getByTestId('selected')).toHaveText('1,2,3')
  await expect(page.getByLabel('Pick 1')).toBeChecked()

  await page.getByLabel('Pick 2').click({ modifiers: ['Control'] })
  await expect(page.getByTestId('selected')).toHaveText('1,3')
  await expect(page.getByLabel('Pick 2')).not.toBeChecked()
})
