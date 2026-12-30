import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'UTC', viewport: { width: 390, height: 844 } })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-15T09:00:00Z'))
  await page.addInitScript(() => localStorage.setItem('token', 'fixture'))
  const tasks = [
    'Water plants',
    'Recycling',
    'Feed the cat',
    'Laundry',
    'Windows',
  ].map((name, index) => ({
    name,
    id: index + 1,
    circleId: 1,
    assignedTo: index === 2 ? 2 : 1,
    createdBy: 1,
    status: index === 3 ? 3 : 0,
    priority: 0,
    plannedFor: null,
    frequencyType: 'daily',
    assignees: [{ userId: index === 2 ? 2 : 1 }],
    nextDueDate: index ? '2026-04-15T16:00:00Z' : '2026-04-14T16:00:00Z',
    completionWindow: index === 4 ? 1 : null,
  }))
  for (const [id, name, assignedTo] of [
    [6, 'Tomorrow mine', 1],
    [7, 'Tomorrow rotation', 2],
    [8, 'Tomorrow unassigned', null],
  ]) {
    tasks.push({
      ...tasks[0],
      id,
      name,
      assignedTo,
      assignStrategy: assignedTo ? 'round_robin' : 'no_assignee',
      assignees: assignedTo ? [{ userId: 1 }, { userId: 2 }] : [],
      nextDueDate: '2026-04-16T12:00:00Z',
    })
  }
  const history = [1, 1, 2, 3].map((status, i) => ({
    id: i + 1,
    choreId: i + 1,
    completedBy: i === 1 ? 2 : 1,
    status,
    performedAt: '2026-04-15T08:00:00Z',
  }))
  history.push(
    { ...history[0], id: 6, performedAt: '2026-04-14T23:59:00Z' },
    { ...history[0], id: 7, pending: true },
  )
  const data = {
    'users/profile': {
      id: 1,
      circleId: 1,
      displayName: 'Alex',
      username: 'alex',
      timezone: 'UTC',
    },
    'circles/members': [
      { userId: 1, circleId: 1, role: 'admin', displayName: 'Alex' },
      { userId: 2, circleId: 1, displayName: 'Sam' },
    ],
    'chores/history': history,
    'chores/': tasks,
  }
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.split('/api/v1/')[1]
    const plan = path.match(/^chores\/(\d+)\/plannedFor$/)
    if (plan) {
      const task = tasks.find(task => task.id === Number(plan[1]))
      task.plannedFor = route.request().postDataJSON().plannedFor
      task.updatedAt = '2026-04-15T09:00:00.56997655Z'
      return route.fulfill({ json: { res: task } })
    } else if (path === 'chores/1/do') {
      tasks[0].nextDueDate = '2026-04-16T16:00:00Z'
      history.push({ ...history[0], id: 5 })
    } else if (path === 'chores/1/undo') {
      tasks[0].nextDueDate = '2026-04-14T16:00:00Z'
      history.pop()
    }
    return route.fulfill({ json: { res: data[path] ?? [] } })
  })
  await page.goto('/')
})

const chooseMine = async page => {
  await page
    .getByRole('button', { name: /^Actions$/ })
    .first()
    .click()
  await page.getByText('Whose tasks', { exact: true }).click()
  await page.getByText('My tasks', { exact: true }).click()
}

test('Overdue shows Plan catch-up beside View all even for one eligible task', async ({
  page,
}) => {
  const header = page
    .getByRole('heading', { name: 'Overdue', exact: true })
    .locator('..')
  await expect(header.getByRole('link', { name: 'View all' })).toBeVisible()
  await header.getByRole('button', { name: 'Plan catch-up' }).click()
  await expect(page.getByRole('dialog')).toContainText('Plan for another day')
  const today = page.getByRole('checkbox', { name: 'Today', exact: true })
  await today.click()
  await expect(today).toBeChecked()
  await expect(page.getByRole('button', { name: 'Save plan' })).toBeVisible()
})

test('Plan catch-up opens for all eligible overdue tasks', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-16T09:00:00Z'))
  await page.reload()
  await page.getByRole('button', { name: 'Plan catch-up' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Plan catch-up')
  const weekend = dialog.getByRole('checkbox', { name: 'Weekend' })
  await weekend.click()
  await expect(weekend).toBeChecked()
  await expect(dialog).toContainText('Water plants')
  await expect(dialog).toContainText('Recycling')
  await expect(dialog).not.toContainText('Feed the cat')
})

for (const path of ['/chores', '/today', '/upcoming']) {
  test(`Plan catch-up saves an overdue task from ${path}`, async ({ page }) => {
    await page.goto(path)
    const plan = page.getByRole('button', { name: 'Plan catch-up' })
    await plan.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Water plants')
    await dialog.getByRole('checkbox', { name: 'Today', exact: true }).click()
    const saving = page.waitForRequest('**/chores/1/plannedFor')
    await dialog.getByRole('button', { name: 'Save plan' }).click()
    expect((await saving).postDataJSON()).toMatchObject({
      nextDueDate: '2026-04-14T16:00:00Z',
      plannedFor: '2026-04-15T23:59:59.000Z',
    })
    await expect(dialog).toHaveCount(0)
    await expect(plan).toHaveCount(0)
    if (path !== '/chores')
      await expect(
        page.getByText('Water plants', { exact: true }).first(),
      ).toBeVisible()
  })
}

test('Plan catch-up works with priority grouping and excludes other assignees', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-04-16T09:00:00Z'))
  await page.evaluate(() =>
    localStorage.setItem('selectedChoreSection', 'priority'),
  )
  await page.goto('/chores')
  await page.getByRole('button', { name: 'Plan catch-up' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Water plants')
  await expect(dialog).toContainText('Recycling')
  await expect(dialog).not.toContainText('Feed the cat')
  await expect(dialog).not.toContainText('Laundry')
})

test('Undo clears a new plan using the revision returned by the server', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Plan catch-up' }).click()
  await page.getByRole('button', { name: 'Save plan' }).click()
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await expect(undo).toBeVisible()
  const saving = page.waitForRequest('**/chores/1/plannedFor')
  await undo.click()
  expect((await saving).postDataJSON()).toMatchObject({
    nextDueDate: '2026-04-14T16:00:00Z',
    plannedFor: null,
    updatedAt: '2026-04-15T09:00:00.56997655Z',
  })
  await expect(
    page.getByRole('button', { name: 'Plan catch-up' }),
  ).toBeVisible()
})

test('Undo cancels a pending offline plan', async ({ context, page }) => {
  const plan = page.getByRole('button', { name: 'Plan catch-up' })
  await plan.click()
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Save plan' }).click()
  await expect(plan).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(plan).toBeVisible()
  await expect(page.getByText('Undone', { exact: true })).toBeVisible()
})

test('Undo restores a removed plan', async ({ page }) => {
  const original = '2026-04-14T23:59:59Z'
  const task = {
    id: 1,
    name: 'Late task',
    assignedTo: 1,
    createdBy: 1,
    circleId: 1,
    assignees: [{ userId: 1 }],
    status: 0,
    priority: 0,
    frequencyType: 'daily',
    nextDueDate: '2026-04-13T16:00:00Z',
    plannedFor: original,
  }
  await page.route('**/api/v1/chores/', route =>
    route.fulfill({ json: { res: [task] } }),
  )
  await page.reload()
  await page.getByRole('button', { name: 'Plan catch-up' }).click()
  await page.getByRole('button', { name: 'Remove plan' }).click()
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await expect(undo).toBeVisible()
  const saving = page.waitForRequest('**/chores/1/plannedFor')
  await undo.click()
  expect((await saving).postDataJSON().plannedFor).toBe(original)
})

test('Undo restores only successful plans after a partial bulk failure', async ({
  page,
}) => {
  const original = '2026-04-14T23:59:59Z'
  const tasks = [1, 2, 3].map(id => ({
    id,
    name: 'Late task ' + id,
    assignedTo: 1,
    createdBy: 1,
    circleId: 1,
    assignees: [{ userId: 1 }],
    status: 0,
    priority: 0,
    frequencyType: 'daily',
    nextDueDate: '2026-04-13T16:00:00Z',
    plannedFor: id === 2 ? original : null,
  }))
  const writes = []
  await page.route('**/api/v1/chores/', route =>
    route.fulfill({ json: { res: tasks } }),
  )
  await page.route('**/api/v1/chores/*/plannedFor', route => {
    const id = Number(route.request().url().split('/').at(-2))
    const { plannedFor } = route.request().postDataJSON()
    writes.push({ id, plannedFor })
    if (id === 3)
      return route.fulfill({
        status: 500,
        json: { error: 'Error updating plan' },
      })
    const task = tasks[id - 1]
    task.plannedFor = plannedFor
    task.updatedAt = '2026-04-15T09:00:00.56997655Z'
    return route.fulfill({ json: { res: task } })
  })
  await page.reload()
  await page.getByRole('button', { name: 'Plan catch-up' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Plan 3 tasks' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Couldn’t save')
  await expect(dialog).toContainText('Late task 3')
  await dialog
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click()
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByText('Undone', { exact: true })).toBeVisible()
  expect(writes).toHaveLength(5)
  expect(writes.slice(3)).toEqual(
    expect.arrayContaining([
      { id: 1, plannedFor: null },
      { id: 2, plannedFor: original },
    ]),
  )
})

test('Coming up combines today and tomorrow and keeps overdue tasks separate', async ({
  page,
}) => {
  const button = name => page.getByRole('button', { name })
  await expect(page.getByText('2 completed')).toBeVisible()
  await expect(page.getByText('1 task needs attention.')).toBeVisible()
  await expect(
    page.getByRole('progressbar', { name: 'Daily progress' }),
  ).toHaveAttribute('aria-valuetext', '2 of 6')
  const section = title =>
    page.getByRole('heading', { name: title, exact: true }).locator('../..')
  const overdue = section('Overdue')
  await expect(section('Today')).toHaveCount(0)
  const upcoming = section('Today and tomorrow')
  await expect(page.getByText('Suggested next')).toHaveCount(0)
  await expect(overdue).toContainText('Water plants')
  await expect(upcoming).toContainText('Recycling')
  await expect(upcoming).toContainText('Tomorrow mine')
  await expect(upcoming).not.toContainText('Water plants')
  await expect(
    upcoming.getByRole('link', { name: 'View all' }),
  ).toHaveAttribute('href', '/chores?filterId=home-due-next-two-days-everyone')
  await expect(button(/^(My day|Our day)$/)).toHaveCount(0)
  await chooseMine(page)
  await expect(page.getByText('1 completed')).toBeVisible()
  await expect(page.getByText('1 task needs attention.')).toBeVisible()
  await overdue.locator('button[aria-label$=": Water plants"]').first().click()
  await expect(page.getByText('2 completed')).toBeVisible()
  await expect(page.getByText('1 task awaiting approval')).toBeVisible()
  await expect(overdue).toHaveCount(0)
  await expect(upcoming).toContainText('Recycling')
  await button('Undo').click()
  await expect(overdue).toContainText('Water plants')
  await expect(page.getByText('1 completed')).toBeVisible()
  await expect(page.getByText('1 task needs attention.')).toBeVisible()
  await button(/Due today/).click()
  await expect(page).toHaveURL(/\/chores\?filterId=home-due-today-mine$/)
})

for (const scope of ['mine', 'everyone']) {
  test(`Tomorrow opens the counted tasks for ${scope}`, async ({ page }) => {
    const card = page.getByRole('button', { name: /^[0-9]+ Tomorrow$/ })
    await expect(card).toHaveText('3Tomorrow')
    if (scope === 'mine') {
      await chooseMine(page)
      await expect(card).toHaveText('1Tomorrow')
    }
    await card.click()
    await expect(page).toHaveURL(
      new RegExp('filterId=home-coming-up-' + scope + '$'),
    )
    await expect(page.getByText('Tomorrow mine', { exact: true })).toBeVisible()
    await expect(page.getByText('Recycling', { exact: true })).toHaveCount(0)
    for (const name of ['Tomorrow rotation', 'Tomorrow unassigned']) {
      await expect(page.getByText(name, { exact: true })).toHaveCount(
        scope === 'mine' ? 0 : 1,
      )
    }
  })
}

for (const scope of ['mine', 'everyone']) {
  test(`Done today opens confirmed completions for ${scope}`, async ({
    page,
  }) => {
    if (scope === 'mine') await chooseMine(page)
    const count = scope === 'mine' ? 1 : 2
    await page.getByRole('link', { name: count + ' completed' }).click()
    await expect(page).toHaveURL(/\/activities\?days=1&status=completed/)
    await expect(page.locator('ol > li')).toHaveCount(count)
    await expect(page.getByText('Water plants', { exact: true })).toBeVisible()
    await expect(page.getByText('Recycling', { exact: true })).toHaveCount(
      count - 1,
    )
    await expect(
      page.getByRole('combobox').filter({ hasText: 'Today' }),
    ).toBeVisible()
  })
}

test('Empty cards leave only the daily overview status', async ({ page }) => {
  await page.route('**/api/v1/chores/', route =>
    route.fulfill({ json: { res: [] } }),
  )
  await page.reload()
  await expect(page.getByText('You’re all caught up.')).toBeVisible()
  await expect(page.getByText('Nothing overdue, nothing waiting')).toHaveCount(
    0,
  )
  await expect(page.getByRole('link', { name: '2 completed' })).toBeVisible()
})

test('Circle shows daily progress separately from overdue and away states', async ({
  page,
}) => {
  const members = [
    'Alex',
    'Amira',
    'James',
    'Sam',
    'Taylor',
    'Zoe',
    'Zuri',
  ].map((displayName, i) => ({ userId: i + 1, circleId: 1, displayName }))
  const task = (id, assignedTo, nextDueDate, extra = {}) => ({
    id,
    assignedTo,
    nextDueDate,
    name: 'Chore ' + id,
    circleId: 1,
    createdBy: 1,
    status: 0,
    priority: 0,
    assignees: [{ userId: assignedTo }],
    ...extra,
  })
  const today = '2026-04-15T16:00:00Z'
  const late = '2026-04-14T16:00:00Z'
  const data = {
    'circles/members': members,
    away: [
      {
        id: 1,
        userId: 5,
        status: 'active',
        startDate: '2026-04-14',
        timezone: 'UTC',
      },
    ],
    'chores/': [
      task(1, 2, today),
      task(2, 3, late),
      task(3, 3, today),
      task(4, 4, '2026-04-16T16:00:00Z'),
      task(5, 4, null),
      task(6, 4, late, { onHold: true }),
      task(7, 4, today, { status: 3 }),
      task(8, 5, late),
      task(9, 6, today),
    ],
    'chores/history': [2, 3, 4, 6].map((completedBy, i) => ({
      id: i + 1,
      choreId: i + 1,
      completedBy,
      status: 1,
      performedAt: i === 3 ? late : '2026-04-15T07:00:00Z',
    })),
  }
  for (const [path, res] of Object.entries(data)) {
    await page.route(
      '**/api/v1/' + path + (path === 'chores/history' ? '*' : ''),
      route => route.fulfill({ json: { res } }),
    )
  }
  await page.reload()
  const member = name => page.getByRole('button', { name, exact: true })
  const partial = member('Amira, 1 open, 1 of 2')
  await expect(partial.locator('circle[stroke-dasharray]')).toHaveAttribute(
    'stroke-dasharray',
    '50 100',
  )
  const james = member('James, 1 overdue, 1 of 3')
  await expect(james.getByText('1 overdue')).toBeVisible()
  await expect(james.getByText('1 of 3')).toHaveCount(0)
  await expect(partial.getByText('1 open')).toBeVisible()
  await expect(partial.getByText('1 of 2')).toHaveCount(0)
  await expect(
    member('Sam, All done, 1 of 1').locator('circle[stroke-dasharray]'),
  ).toHaveAttribute('stroke-dasharray', '100 100')
  await expect(member('Taylor, Away')).toBeVisible()
  await expect(member('Zuri, Nothing due')).toBeVisible()
  await expect(member('Zuri, Nothing due').locator('circle')).toHaveCount(0)
  await expect(member('Taylor, Away').locator('circle')).toHaveCount(0)
  await expect(member('Zoe, 1 open, 0 of 1').locator('circle')).toHaveCount(1)
  await chooseMine(page)
  await expect(partial).toBeVisible()
  await partial.click()
  await expect(page).toHaveURL(/filterId=assignedTo:2/)
})

test('The headline counts only overdue tasks, then switches to due today', async ({
  page,
}) => {
  const tasks = [14, 14, 15].map((day, index) => ({
    id: index + 1,
    name: 'Task ' + index,
    circleId: 1,
    assignedTo: 1,
    createdBy: 1,
    status: 0,
    priority: 0,
    assignees: [{ userId: 1 }],
    nextDueDate: `2026-04-${day}T16:00:00Z`,
  }))
  await page.route('**/api/v1/chores/', route =>
    route.fulfill({ json: { res: tasks } }),
  )
  await page.reload()
  await expect(page.getByText('2 tasks need attention.')).toBeVisible()
  tasks.splice(0, 2)
  await page.reload()
  await expect(page.getByText('1 task due today.')).toBeVisible()
  await expect(page.getByRole('link', { name: '2 completed' })).toBeVisible()
})
