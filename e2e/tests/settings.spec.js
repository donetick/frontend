import { expect, test } from '@playwright/test'

// Exercise the actual routes, with the server resolving sparse event overrides.
const preview = async (page, { plus = true } = {}) => {
  const user = {
    id: 1,
    circleID: 1,
    userType: 0,
    displayName: 'Alex',
    username: 'alex',
    timezone: 'America/New_York',
    expiration: plus ? '2099-01-01' : null,
  }
  let preferences = {
    profile: 'quiet',
    overrides: { on_assignment: true },
    digestHour: 8,
  }
  const saves = []
  await page.addInitScript(() => {
    localStorage.setItem('token', 'preview')
    localStorage.setItem(
      'CapacitorStorage.customServerUrl',
      'https://api.donetick.com',
    )
  })
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/\/$/, '')
    let json = { res: [] }
    if (path.endsWith('/resource')) json = { api_version: 'preview' }
    if (path.endsWith('/users/profile')) json = { res: user }
    if (path.endsWith('/circles/members'))
      json = { res: [{ ...user, userId: user.id, role: 'admin' }] }
    if (path.endsWith('/users/notifications/preferences')) {
      if (request.method() === 'PUT') {
        preferences = request.postDataJSON()
        saves.push(preferences)
      }
      json = { ...preferences, effective: preferences.overrides }
    }
    await route.fulfill({ json })
  })
  return saves
}

test('summaries are directly editable and share one local time', async ({
  isMobile,
  page,
}) => {
  const saves = await preview(page)
  if (isMobile) {
    await page.goto('/more')
    const more = page.getByRole('navigation', { name: 'More' })
    await expect(more).toBeVisible()
    await expect(more.getByRole('link', { name: /Notifications/ })).toHaveCount(
      0,
    )
    await more.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(page).toHaveURL(/\/settings$/)
    await page
      .getByRole('link', { name: /Notifications.*Summaries off/ })
      .click()
  } else {
    await page.goto('/settings/profile')
    await page.getByPlaceholder('Search settings').fill('weekly')
    await page.getByRole('link', { name: /Weekly summary/ }).click()
  }
  const summaries = page.getByRole('region', { name: 'Summaries' })
  await expect(summaries).toBeVisible()
  const time = summaries.getByRole('combobox', { name: 'Summary time' })
  await expect(time).toBeHidden()
  await summaries.getByText('Weekly summary', { exact: true }).click()
  await expect(time).toBeEnabled()
  await expect(page.getByText('America/New York')).toBeVisible()
  await time.click()
  await page.getByRole('option', { name: '10:00 AM', exact: true }).click()
  await expect(time).toHaveText('10:00 AM')
  await page.getByText('Daily summary', { exact: true }).click()
  await expect(time).toBeEnabled()
  expect(saves.at(-1)).toEqual({
    profile: 'quiet',
    overrides: { on_assignment: true, weekly_digest: true, daily_digest: true },
    digestHour: 10,
  })
  const tasks = page.getByRole('button', { name: /Task reminders/ })
  await expect(tasks).toHaveAttribute('aria-expanded', 'false')
  await tasks.click()
  await expect(page.getByText('New task for you')).toBeVisible()
  if (!isMobile) {
    await page.getByRole('button', { name: /Notification preset/ }).click()
    await page.getByRole('button', { name: 'Reset to Quiet' }).click()
    await expect(time).toBeHidden()
    expect(saves.at(-1)).toEqual({
      profile: 'quiet',
      overrides: {},
      digestHour: 10,
    })
  } else {
    await page.goBack()
    await expect(page.getByText('Daily and weekly at 10:00 AM')).toBeVisible()
  }
})

test('Plus summaries are labeled before a free user taps one', async ({
  page,
}) => {
  const saves = await preview(page, { plus: false })
  await page.goto('/settings/notifications')
  const summaries = page.getByRole('region', { name: 'Summaries' })
  await expect(summaries.getByText('Plus', { exact: true })).toHaveCount(2)
  await summaries.getByText('Daily summary', { exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(
    'daily and weekly summaries',
  )
  expect(saves).toEqual([])
})

test('More respects a pinned Settings tab', async ({ isMobile, page }) => {
  test.skip(!isMobile, 'More only exists on phones')
  await preview(page)
  await page.addInitScript(() => {
    localStorage.setItem(
      'bottomNavConfig',
      JSON.stringify([{ id: 'settings', enabled: true, order: 0 }]),
    )
  })
  await page.goto('/more')
  const more = page.getByRole('navigation', { name: 'More' })
  await expect(more).toBeVisible()
  await expect(
    more.getByRole('link', { name: /Notifications|Settings/ }),
  ).toHaveCount(0)
  await expect(page.locator('a[href="/settings"]:visible')).toHaveCount(1)
})

test('standalone Back handles a direct settings link without leaving the app', async ({
  isMobile,
  page,
}) => {
  await preview(page)
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window)
    window.matchMedia = query =>
      match(query === '(display-mode: standalone)' ? 'all' : query)
  })
  await page.goto('/settings/profile')
  const back = page.getByRole('button', { name: 'Back', exact: true })
  await back.click()
  if (isMobile) {
    await expect(page).toHaveURL(/\/settings$/)
    await back.click()
  }
  await expect(page).toHaveURL(/\/chores$/)
  await expect(back).toHaveCount(0)
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
})

test('signed-in visitors do not keep the login redirect in history', async ({
  page,
}) => {
  await preview(page)
  await page.goto('/login')
  await page.getByRole('button', { name: 'Continue as Alex' }).click()
  await expect(page).toHaveURL(/\/home$/, { timeout: 10000 })
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
})
