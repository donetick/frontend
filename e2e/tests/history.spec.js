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

const openPoints = async (page, role = 'member', path = '/points') => {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const records = [
    {
      ...entry,
      id: 21,
      performedAt: yesterday.toISOString(),
      points: 5,
      notes: 'Fresh soil.',
    },
    {
      ...entry,
      id: 22,
      choreId: 43,
      performedAt: new Date().toISOString(),
      completedBy: 2,
      assignedTo: 2,
      points: 8,
      notes: '',
    },
    {
      ...entry,
      id: 23,
      choreId: 44,
      performedAt: new Date().toISOString(),
      completedBy: 2,
      assignedTo: 2,
      status: 2,
      points: 0,
      notes: '',
    },
  ]
  await page.route('**/api/v1/chores/history?**', route =>
    route.fulfill({ json: { res: records } }),
  )
  await page.route('**/api/v1/rewards**', route =>
    route.fulfill({
      json: route.request().url().includes('redemptions')
        ? [
            {
              id: 1,
              userId: 2,
              rewardName: 'Movie night',
              status: 0,
              pointsCost: 10,
            },
          ]
        : [{ id: 1, name: 'Movie night', isActive: true, pointsCost: 10 }],
    }),
  )
  await page.goto(
    '/e2e/fixtures/history.html?role=' +
      role +
      '&path=' +
      encodeURIComponent(path),
  )
}

test('earnings link keeps the selected member, time period and awarded points', async ({
  page,
}) => {
  await openPoints(page)
  await expect(page.getByText('42 points available')).toBeVisible()
  await page.getByRole('button', { name: /Sam.*8 pts/ }).click()
  await expect(page.getByText('27 points available')).toBeVisible()
  await expect(page.getByText('Browse rewards')).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Time Period' }).click()
  await page.getByRole('option', { name: 'Last 30 days' }).click()
  const all = page.getByRole('link', { name: 'See all' })
  await expect(all).toHaveAttribute(
    'href',
    '/activities?days=30&member=2&hasPoints=1',
  )
  await all.click()
  await expect(page.getByText('8 points earned')).toBeVisible()
  await expect(page.getByText('Walk the dog')).toHaveCount(0)
  await expect(page.getByText('Water the plants')).toHaveCount(0)
  await page.getByRole('button', { name: /Empty the dishwasher.*Sam/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Points earned')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Edit Entry' })).toHaveCount(
    0,
  )
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(page.getByText('Walk the dog')).toBeVisible()
  await expect(page.getByText('Yesterday')).toBeVisible()
})

test('history breakdown follows search and no matches can be cleared', async ({
  page,
}) => {
  await openPoints(page, 'member', '/activities')
  await page.getByPlaceholder('Search history').fill('Fresh soil')
  await page.getByRole('button', { name: 'History breakdown' }).click()
  const modal = page.getByRole('dialog')
  await expect(modal.getByText('Completed', { exact: true })).toBeVisible()
  await expect(modal.getByText('Skipped', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByPlaceholder('Search history').fill('zzzxxx')
  await expect(page.getByText('No matching history')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByText('Skipped', { exact: true })).toBeVisible()
})

test('members can browse their own rewards but cannot review requests', async ({
  page,
}) => {
  await openPoints(page)
  await expect(page.getByText(/request to review/)).toHaveCount(0)
  await page.getByRole('link', { name: 'Browse rewards' }).click()
  await expect(page.getByText('Movie night')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Use points' })).toBeVisible()
  await expect(page.getByTestId('open-add-reward-modal')).toHaveCount(0)
  await openPoints(page, 'member', '/points?tab=requests')
  await expect(page.getByRole('button', { name: 'Use points' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0)
})

test('managers can review requests and only admins can manually use points', async ({
  page,
}) => {
  await openPoints(page, 'manager')
  await page.getByRole('button', { name: /Sam.*8 pts/ }).click()
  await expect(page.getByText('27 points available')).toBeVisible()
  await expect(page.getByText('Use points manually')).toHaveCount(0)
  await page.getByRole('link', { name: /request to review/ }).click()
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible()
  await page.getByRole('link', { name: 'Points' }).click()
  await expect(page.getByText('27 points available')).toBeVisible()
  await openPoints(page, 'admin')
  await page.getByRole('button', { name: /Sam.*8 pts/ }).click()
  await page.getByRole('button', { name: 'Use points manually' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: 'Add 5 points' }).click()
  await expect(modal.getByText('22 points left')).toBeVisible()
  const path = '**/api/v1/circles/9/members/points/redeem'
  await page.route(path, r => r.fulfill({ status: 200, json: {} }))
  const request = page.waitForRequest(path)
  await modal.getByRole('button', { name: 'Use points' }).click()
  expect((await request).postDataJSON()).toEqual({ userId: 2, points: 5 })
  await expect(modal).toHaveCount(0)
})

test('circle comparison counts completions and the trend uses the selected member', async ({
  page,
}) => {
  await openPoints(page)
  await page.getByRole('combobox', { name: 'Compare by' }).click()
  await page.getByRole('option', { name: 'Tasks' }).click()
  await page.getByRole('button', { name: /Sam.*1 task/ }).click()
  await page.getByRole('button', { name: 'Actions', exact: true }).click()
  await page.getByText('Points over time').click()
  await expect(
    page.getByRole('dialog').getByText('8 pts', { exact: true }),
  ).toBeVisible()
})
