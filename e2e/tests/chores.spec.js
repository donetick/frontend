import { expect, test } from '../fixtures/auth.js'
import { API_URL } from '../global-setup.js'

test.describe('Chores – Create', () => {
  // All tests in this suite run as the pre-authenticated E2E user
  test.use({
    storageState: '.auth/state.json',
  })

  test('creates a daily recurring chore and confirms it appears in the list', async ({
    page,
  }) => {
    const choreName = `E2E Daily Chore ${Date.now()}`

    // ── Navigate to the create chore page ────────────────────────────────
    await page.goto('/chores/create')

    // ── Fill in the chore name ────────────────────────────────────────────
    await page.getByRole('textbox', { name: 'Task name' }).fill(choreName)

    // ── Make it repeat ────────────────────────────────────────────────────
    await page.getByTitle('Change repeat').click()
    await page.getByLabel('Every day').click()
    await page.getByRole('button', { name: 'Done' }).click()

    // The due date is auto-populated to today once a repeating type is selected.
    // No manual date entry required unless testing date-specific behaviour.

    // ── Save ──────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: 'Create', exact: true }).click()

    // After save the app navigates back to the chore list
    await page.waitForURL('**/chores', { timeout: 15_000 })

    // ── Verify the chore appears in the UI ───────────────────────────────
    await expect(page.getByText(choreName)).toBeVisible({ timeout: 10_000 })

    // ── Verify the chore exists in the API ───────────────────────────────
    const token = await page.evaluate(() => localStorage.getItem('token'))
    const apiRes = await fetch(`${API_URL}/api/v1/chores/`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(apiRes.ok).toBe(true)

    const { res: chores } = await apiRes.json()
    const created = chores.find(c => c.name === choreName)
    expect(created).toBeDefined()
    expect(created.frequencyType).toBe('daily')
  })
})
