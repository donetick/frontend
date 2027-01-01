import { expect, test } from '@playwright/test'

const toastBounds = page => page.getByRole('status').boundingBox()

test.beforeEach(async ({ isMobile, page }) => {
  await page.goto('/e2e/fixtures/notification-placement.html')
  if (isMobile) {
    await page.evaluate(() =>
      document.documentElement.style.setProperty(
        '--safe-area-inset-bottom',
        '34px',
      ),
    )
  }
  await page.getByRole('button', { name: 'Complete' }).click()
  await expect(page.getByRole('status')).toBeVisible()
  await page.getByRole('status').evaluate(async node => {
    await Promise.all(node.getAnimations().map(animation => animation.finished))
  })
})

test('Undo stays above navigation and quick add when changing screens', async ({
  isMobile,
  page,
}) => {
  const { height, width } = page.viewportSize()
  const toast = await toastBounds(page)
  if (isMobile) {
    const nav = await page.getByRole('navigation').boundingBox()
    expect(nav.y - toast.y - toast.height).toBeCloseTo(16)
    expect(toast.x * 2 + toast.width).toBeCloseTo(width)
  } else {
    expect(width - toast.x - toast.width).toBeCloseTo(16)
    expect(height - toast.y - toast.height).toBeCloseTo(16)
  }

  await page.getByText('Open home').click()
  const capture = await page
    .getByRole('button', { name: /Add a task/ })
    .locator('..')
    .boundingBox()
  const moved = await toastBounds(page)
  expect(capture.y - moved.y - moved.height).toBeGreaterThanOrEqual(12)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Task restored')).toBeVisible()
})

test('mobile task footer includes the safe area exactly once', async ({
  isMobile,
  page,
}) => {
  test.skip(!isMobile, 'The footer is fixed only on phones')
  await page.getByRole('link', { name: 'Task', exact: true }).click()
  const footer = await page.getByRole('contentinfo').boundingBox()
  await expect
    .poll(async () => {
      const toast = await toastBounds(page)
      return footer.y - toast.y - toast.height
    })
    .toBeCloseTo(16)
})
