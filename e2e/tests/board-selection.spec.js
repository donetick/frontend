import { expect, test } from '@playwright/test'

const task = (page, id) => page.getByText(`Task ${id}`, { exact: true })

const open = async (page, view, width = 1280) => {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`/e2e/fixtures/board-selection.html?view=${view}`)
  await expect(task(page, 1)).toBeVisible()
}

test.beforeEach(async ({ page: _page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Needs a keyboard')
})

for (const [name, view, width] of [
  ['project board', 'board'],
  ['project list', 'list'],
  ['week board', 'week'],
  ['week agenda', 'week', 600],
]) {
  test(`${name}: Ctrl and Shift+click select tasks`, async ({ page }) => {
    await open(page, view, width)
    const selected = page.getByTestId('selected')

    for (const key of ['Control', 'Meta']) {
      await task(page, 2).click({ modifiers: [key] })
      await expect(selected).toHaveText('2')
      await task(page, 2).click({ modifiers: [key] })
      await expect(selected).toHaveText('')
    }

    await task(page, 2).click({ modifiers: ['Control'] })
    // On into the next column or day, and past it.
    await task(page, 5).click({ modifiers: ['Shift'] })
    await expect(selected).toHaveText('2,3,4,5')
    await task(page, 3).click({ modifiers: ['Control'] })
    await expect(selected).toHaveText('2,4,5')
    // Selecting is on, so a plain click adds.
    await task(page, 6).click()
    await expect(selected).toHaveText('2,4,5,6')
    await expect(page.getByTestId('path')).toHaveText('/')
  })
}

test('a plain click on a card still opens the task', async ({ page }) => {
  await open(page, 'board')
  await task(page, 3).click()
  await expect(page.getByTestId('path')).toHaveText('/chores/3')
  await expect(page.getByTestId('selected')).toHaveText('')
})

test('Ctrl+click on a card button selects instead', async ({ page }) => {
  await open(page, 'list')
  await page
    .getByRole('checkbox', { name: /: Task 3$/ })
    .click({ modifiers: ['Control'] })
  await expect(page.getByTestId('selected')).toHaveText('3')
  await expect(page.getByTestId('actions')).toHaveText('')
})

test('a range skips folded sections', async ({ page }) => {
  await open(page, 'list')
  await page.getByText('Doing', { exact: true }).click()
  await expect(task(page, 3)).toBeHidden()
  await task(page, 1).click({ modifiers: ['Control'] })
  await task(page, 5).click({ modifiers: ['Shift'] })
  await expect(page.getByTestId('selected')).toHaveText('1,2,5')
})

test('Ctrl+Enter on a focused card keeps it selected', async ({ page }) => {
  for (const view of ['board', 'list']) {
    await open(page, view)
    await task(page, 1).click({ modifiers: ['Control'] })
    await task(page, 2).click()
    await expect(page.getByTestId('selected')).toHaveText('1,2')
    await page.keyboard.press('Control+Enter')
    await expect(page.getByTestId('selected')).toHaveText('1,2')
  }
})
