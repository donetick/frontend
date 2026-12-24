// These cases are part of the standalone motion suite (see motion.config.js).
import { expect, test } from '@playwright/test'

const html = page => page.locator('html')

for (const scheme of ['light', 'dark']) {
  test(`first launch opens onboarding in the OS ${scheme} mode without a flash`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    // Record every scheme Joy applies, so a brief wrong one also fails.
    await page.addInitScript(() => {
      window.appliedSchemes = []
      new MutationObserver(() => {
        const value = document.documentElement.getAttribute(
          'data-joy-color-scheme',
        )
        if (value) window.appliedSchemes.push(value)
      }).observe(document, {
        attributes: true,
        attributeFilter: ['data-joy-color-scheme'],
        subtree: true,
      })
    })
    await page.goto('/onboarding')
    await expect(page.getByRole('button').first()).toBeVisible()
    await expect(page).toHaveURL(/\/onboarding/)
    await expect(html(page)).toHaveAttribute('data-joy-color-scheme', scheme)
    const applied = await page.evaluate(() => window.appliedSchemes)
    expect([...new Set(applied)]).toEqual([scheme])
  })
}

test('follows the OS live until a mode is chosen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/onboarding')
  await expect(html(page)).toHaveAttribute('data-joy-color-scheme', 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html(page)).toHaveAttribute('data-joy-color-scheme', 'dark')

  await page.evaluate(() => localStorage.setItem('joy-mode', 'light'))
  await page.reload()
  await expect(html(page)).toHaveAttribute('data-joy-color-scheme', 'light')
})
