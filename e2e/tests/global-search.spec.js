import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/global-search.html')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('combobox')).toBeFocused()
  await expect(page.getByRole('listbox')).toHaveAttribute('aria-busy', 'false')
})

test('promotes people, opens the right destination, and restores the search on Back', async ({
  isMobile,
  page,
}) => {
  const input = page.getByRole('combobox')
  const options = page.getByRole('option')
  await expect(options).toHaveCount(3)
  expect(await page.evaluate(() => window.searchLoads)).toBe(1)
  await input.fill('Sam')
  await expect(options.first()).toContainText('View tasks assigned to Sam')
  await expect(options.first()).toHaveAttribute(
    'aria-selected',
    String(!isMobile),
  )
  await expect(options).toHaveCount(5)
  await input.press('Enter')
  await expect(page).toHaveURL(/chores\?filterId=assignedTo:2$/)
  await page.goBack()
  await expect(input).toHaveValue('Sam')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(input).toBeFocused()
  await expect(options.first()).toContainText('Sam')
  await page.getByRole('button', { name: 'Clear recent items' }).click()
  await expect(options).toHaveCount(3)
})

test('expands results in place and preserves the scroll offset', async ({
  page,
}) => {
  await page.setViewportSize({ width: page.viewportSize().width, height: 500 })
  const input = page.getByRole('combobox')
  await input.fill('Kitchen')
  await expect(page.getByRole('option').first()).toContainText('Project')
  await page.getByRole('option', { name: 'Show all 9' }).click()
  const last = page.getByRole('option', { name: /Check pantry/ })
  await last.scrollIntoViewIfNeeded()
  const offset = () =>
    page.getByRole('listbox').evaluate(el => el.parentElement.scrollTop)
  const y = await offset()
  expect(y).toBeGreaterThan(0)
  await last.click()
  await expect(page).toHaveURL(/chores\/9$/)
  await page.goBack()
  await expect(last).toBeVisible()
  await expect.poll(offset).toBe(y)
  await page.getByRole('option', { name: 'Show fewer' }).click()
  await expect(last).toHaveCount(0)
})

test('reveals note text and reversibly includes archived tasks', async ({
  page,
}) => {
  const input = page.getByRole('combobox')
  await input.fill('baking soda')
  await expect(page.getByRole('option').first()).toContainText(
    'Buy more baking soda',
  )
  await input.fill('Replace filter')
  await expect(page.getByText('No matches on this device')).toBeVisible()
  await page.getByRole('button', { name: 'Include archived tasks' }).click()
  await expect(page.getByRole('option').first()).toContainText('Home')
  await page.getByRole('button', { name: 'Archived included' }).click()
  await expect(page.getByText('No matches on this device')).toBeVisible()
  await input.press('Enter')
  await expect(page).toHaveURL(/chores\?add_task=1$/)
  await expect(page.locator('output')).toContainText('Replace filter')
})

test('supports command mode and keyboard selection', async ({ page }) => {
  const input = page.getByRole('combobox')
  await input.fill('/')
  await expect(page.getByRole('option')).toHaveCount(16)
  await input.press('Backspace')
  await expect(page.getByRole('option')).toHaveCount(3)
  await input.press('Escape')
  await expect(input).toHaveCount(0)
  await page.keyboard.press('Control+Shift+k')
  await expect(page.getByRole('option')).toHaveCount(16)
  await input.fill('today')
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(page).toHaveURL(/today$/)
})

test('does not show another account’s recents', async ({ page }) => {
  const input = page.getByRole('combobox')
  await input.fill('Kitchen')
  await input.press('Enter')
  await page.getByRole('button', { name: 'Switch account' }).click()
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByRole('option')).toHaveCount(3)
  await expect(page.getByText('Kitchen')).toHaveCount(0)
})
