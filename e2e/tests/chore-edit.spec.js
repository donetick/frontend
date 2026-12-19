import { expect, test } from '../fixtures/auth.js'
import { API_URL } from '../global-setup.js'

test.describe('ChoreEdit', () => {
  // All tests in this suite run as the pre-authenticated E2E user
  test.use({
    storageState: '.auth/state.json',
  })

  test('blocks save and shows an error when the name is left blank', async ({
    page,
  }) => {
    // ── Navigate to the create chore page, leave the form at defaults ──────
    await page.goto('/chores/create')

    // ── Attempt to save without a name ──────────────────────────────────────
    await page.getByRole('button', { name: 'Create', exact: true }).click()

    // ── The validation error is shown and we never leave the create page ───
    await expect(page.getByText('A task needs a name.').first()).toBeVisible({
      timeout: 5_000,
    })
    await expect(page).toHaveURL(/\/chores\/create/)
  })

  test('days-of-the-week repeat: blocks save with no days selected, then succeeds once days are chosen', async ({
    page,
  }) => {
    const choreName = `E2E Weekly Chore ${Date.now()}`

    // ── Navigate to the create chore page ────────────────────────────────
    await page.goto('/chores/create')

    // ── Fill in the chore name ────────────────────────────────────────────
    await page.getByRole('textbox', { name: 'Task name' }).fill(choreName)

    // ── Switch to a custom "days of the week" schedule ───────────────────
    await page.getByTitle('Change repeat').click()
    await page.getByLabel('Custom').click()
    await page.getByLabel('Days of the Week').click()

    // ── It cannot be applied without a day ───────────────────────────────
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(
      page.getByText('Please select at least one day of the week').first(),
    ).toBeVisible({ timeout: 5_000 })

    // ── Select Monday and Wednesday, then create ─────────────────────────
    await page.getByLabel('Mon', { exact: true }).click()
    await page.getByLabel('Wed', { exact: true }).click()
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByTitle('Change repeat')).toContainText(
      'Every Mon, Wed',
    )
    await page.getByRole('button', { name: 'Create', exact: true }).click()

    await page.waitForURL('**/chores', { timeout: 15_000 })
    await expect(page.getByText(choreName)).toBeVisible({ timeout: 10_000 })

    // ── Verify the chore exists in the API with the selected days ─────────
    const token = await page.evaluate(() => localStorage.getItem('token'))
    const apiRes = await fetch(`${API_URL}/api/v1/chores/`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    expect(apiRes.ok).toBe(true)

    const { res: chores } = await apiRes.json()
    const created = chores.find(c => c.name === choreName)
    expect(created).toBeDefined()
    expect(created.frequencyType).toBe('days_of_the_week')
    expect([...(created.frequencyMetadata?.days || [])].sort()).toEqual([
      'monday',
      'wednesday',
    ])
  })

  test('creates a chore, then edits it in place on its own page', async ({
    page,
  }) => {
    const originalName = `E2E Edit Chore ${Date.now()}`
    const updatedName = `${originalName} Updated`
    const updatedDescription = `Updated by e2e ${Date.now()}`

    // ── Create a simple one-off chore, with a subtask left unconfirmed ─────
    await page.goto('/chores/create')
    await page.getByRole('textbox', { name: 'Task name' }).fill(originalName)
    await page.getByRole('button', { name: 'Subtasks' }).click()
    await page.getByPlaceholder('Add subtask').fill('First step')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await page.waitForURL('**/chores', { timeout: 15_000 })

    // ── Look it up via the API ──────────────────────────────────────────────
    const token = await page.evaluate(() => localStorage.getItem('token'))
    const get = async path => {
      const response = await fetch(`${API_URL}/api/v1/chores/${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      expect(response.ok).toBe(true)
      return (await response.json()).res
    }
    const created = (await get('')).find(c => c.name === originalName)
    expect(created).toBeDefined()
    // Default self-assignment: exactly one assignee, matching assignedTo.
    expect(created.assignees?.length).toBe(1)
    expect(created.assignedTo).toBe(created.assignees[0].userId)

    // ── The old editor address leads to the task itself ────────────────────
    await page.goto(`/chores/${created.id}/edit`)
    await expect(page).toHaveURL(new RegExp(`/chores/${created.id}$`))
    await expect(page.getByText('First step')).toBeVisible()

    // ── Each change saves on its own ───────────────────────────────────────
    await page.getByRole('button', { name: 'Edit title' }).click()
    await page.getByRole('textbox', { name: 'Edit title' }).fill(updatedName)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      updatedName,
    )

    await page.getByRole('button', { name: /Add description/ }).click()
    await page.locator('.ql-editor').fill(updatedDescription)
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByRole('textbox', { name: 'Edit description' }),
    ).toHaveCount(0)

    await page.getByTitle('Change who does it').click()
    await page.getByRole('button', { name: /^Anyone/ }).click()
    await expect(page.getByText('Task updated')).toBeVisible()
    await expect(page.getByTitle('Change who does it')).toContainText('Anyone')

    const updated = await get(created.id)
    expect(updated.name).toBe(updatedName)
    expect(updated.description).toContain(updatedDescription)
    expect(updated.assignees ?? []).toHaveLength(0)
    expect(updated.assignedTo).toBeFalsy()

    // ── Undo puts the person back ──────────────────────────────────────────
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByTitle('Change who does it')).not.toContainText(
      'Anyone',
    )
    await expect
      .poll(async () => (await get(created.id)).assignedTo)
      .toBe(created.assignedTo)
  })
})
