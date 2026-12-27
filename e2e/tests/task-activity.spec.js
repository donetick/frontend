import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/task-activity.html')
})

test('short notes are readable and blank notes take no space', async ({
  page,
}) => {
  const rows = page.getByRole('listitem')
  const short = rows.first()
  await expect(short.locator('strong')).toHaveText('spare key')
  await short.getByText('spare key').click()
  await expect(short.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(rows.nth(3).locator('.ql-editor')).toHaveCount(0)
})

test('only the selected note expands beyond three lines', async ({ page }) => {
  const row = page.getByRole('listitem').nth(1)
  const toggle = row.getByRole('button')
  await expect(toggle).toHaveAccessibleName('Show more')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  const lines = () =>
    toggle.evaluate(button => {
      const preview = document.getElementById(
        button.getAttribute('aria-controls'),
      )
      const editor = preview.querySelector('.ql-editor')
      return (
        preview.clientHeight / parseFloat(getComputedStyle(editor).lineHeight)
      )
    })
  expect(await lines()).toBeCloseTo(3)
  await toggle.press('Enter')
  await expect(toggle).toHaveAccessibleName('Show less')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(await lines()).toBeGreaterThan(3)
  await expect(row.getByRole('link')).toBeInViewport()
  await expect(page.getByRole('button', { expanded: true })).toHaveCount(1)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(await lines()).toBeCloseTo(3)
})

test('reaching a clipped link by keyboard reveals it', async ({ page }) => {
  const row = page.getByRole('listitem').nth(1)
  await row.getByRole('button').focus()
  await page.keyboard.press('Shift+Tab')
  await expect(row.getByRole('link')).toBeFocused()
  await expect(row.getByRole('link')).toBeInViewport()
  await expect(row.getByRole('button')).toHaveAttribute('aria-expanded', 'true')
})

test('the toggle follows wrapping at the available width', async ({ page }) => {
  const row = page.getByRole('listitem').nth(2)
  const toggle = row.getByRole('button')
  await page.setViewportSize({ height: 800, width: 340 })
  await expect(toggle).toBeVisible()
  await page.setViewportSize({ height: 800, width: 1024 })
  await expect(toggle).toHaveCount(0)
})

test('a photo-only note expands from a thumbnail', async ({ page }) => {
  const row = page.getByRole('listitem').last()
  const photo = row.getByRole('img', { name: 'Receipt' })
  const toggle = row.getByRole('button')
  await expect(toggle).toBeVisible()
  const thumbnail = await photo.boundingBox()
  await toggle.click()
  expect((await photo.boundingBox()).height).toBeGreaterThan(thumbnail.height)
})
