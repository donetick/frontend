// /templates?routine=<id> from signed out to the setup screen. The API is
// mocked, so no backend or database is needed.
import { expect, test } from '@playwright/test'

// Matches the mocked profile, so the timezone prompt stays closed.
test.use({ timezoneId: 'UTC' })

const ROUTINE = '/templates?routine=bin-night'
const setupUrl = /\/templates\?routine=bin-night$/

// Returns every request that would have created a task.
async function mockApi(page, { createdAt = '2020-01-01T00:00:00Z' } = {}) {
  const created = []
  const session = {
    token: 'e2e',
    expire: '2099-01-01T00:00:00Z',
    refresh_token: 'e2e',
    refresh_token_expiry: '2099-01-01T00:00:00Z',
  }
  await page.route(
    url => url.pathname.startsWith('/api/'),
    async route => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, '')
      if (request.method() === 'POST' && path.startsWith('/chores'))
        created.push(path)
      if (path === '/projects')
        return route.fulfill({ json: { res: [{ id: 42, name: 'Garden' }] } })
      if (path === '/auth/') return route.fulfill({ status: 201, json: {} })
      if (path === '/auth/login') return route.fulfill({ json: session })
      if (path === '/users/profile')
        return route.fulfill({
          json: {
            res: {
              id: 1,
              circleID: 1,
              username: 'alex',
              displayName: 'Alex',
              created_at: createdAt,
              timezone: 'UTC',
            },
          },
        })
      return route.fulfill({ json: { res: [] } })
    },
  )
  return created
}

const button = (page, name) => page.getByRole('button', { name, exact: true })

const savedRoutine = page =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('pending_routine'))?.id ?? null,
  )

const expectSetup = async (page, url = setupUrl) => {
  await expect(page).toHaveURL(url)
  await expect(
    page.getByRole('dialog').getByText('Trash and recycling', { exact: true }),
  ).toBeVisible()
  await expect(button(page, /^Add routine/)).toBeEnabled()
}

// A cold load of the dev server can outlast a short action timeout.
const signIn = async page => {
  await expect(page.getByPlaceholder(/username/i)).toBeVisible({
    timeout: 15_000,
  })
  await page.getByPlaceholder(/username/i).fill('alex')
  await page.locator('input[type="password"]').fill('password123')
  await button(page, 'Sign in').click()
}

test('a signed-out visitor signs in and lands on the routine setup', async ({
  page,
}) => {
  const created = await mockApi(page)
  await page.goto(ROUTINE)
  await expect(page).toHaveURL(/\/login$/)
  expect(await savedRoutine(page)).toBe('bin-night')
  await page.reload()
  await signIn(page)
  await expectSetup(page)
  expect(await savedRoutine(page)).toBe(null)
  expect(created).toEqual([])

  // Closing is final: home no longer reopens the routine.
  await button(page, 'Close dialog').click()
  await page.goto('/')
  await expect(page).not.toHaveURL(/templates/)
})

for (const via of ['Continue', 'Start with a ready-made routine']) {
  test(`signup and onboarding keep the routine (${via})`, async ({ page }) => {
    const created = await mockApi(page, {
      createdAt: new Date().toISOString(),
    })
    await page.goto(ROUTINE)
    await expect(page).toHaveURL(/\/login$/)
    await page.getByRole('button', { name: /create|sign up/i }).click()
    await page.getByLabel(/email/i).fill('alex@example.com')
    await page.getByLabel(/^username/i).fill('alex')
    await page.locator('input[type="password"]').fill('password123')
    const name = page.getByLabel(/name/i).last()
    if (await name.isVisible()) await name.fill('Alex')
    await page.locator('button[type="submit"]').click()

    await expect(page).toHaveURL(/heard-about/)
    await page.getByRole('button', { name: /^(Skip|Continue)$/ }).click()
    await page.getByRole('button', { name: /Start my own/ }).click()
    await expect(page).toHaveURL(/starter/)
    await page.getByText('Just me', { exact: true }).click()
    await page.getByText('Cleaning', { exact: true }).click()
    await button(page, 'Show suggestions').click()
    await button(page, 'Skip for now').click()
    // Only self-hosted instances are offered Bridge on the way.
    const ready = page.getByRole('heading', { name: 'Your list is ready' })
    const notNow = button(page, 'Not now')
    await expect(ready.or(notNow)).toBeVisible()
    if (await notNow.isVisible()) await notNow.click()
    expect(await savedRoutine(page)).toBe('bin-night')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Your list is ready',
      { timeout: 10_000 },
    )
    await button(page, via).click({ timeout: 10_000 })
    await expectSetup(page)
    expect(created).toEqual([])
  })
}

test('an expired session signs in again and returns to the setup', async ({
  page,
}) => {
  await mockApi(page)
  await page.goto('/login')
  await page.evaluate(() => {
    localStorage.setItem('token', 'old')
    localStorage.setItem('token_expiry', '2020-01-01T00:00:00Z')
    localStorage.setItem('refresh_token', 'old')
    localStorage.setItem('refresh_token_expiry', '2020-01-01T00:00:00Z')
  })
  const expired = route => route.fulfill({ status: 401, json: {} })
  await page.route('**/api/v1/**', expired)
  await page.goto(ROUTINE + '&project=42')
  await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 })
  await page.unroute('**/api/v1/**', expired)
  await signIn(page)
  await expectSetup(page, /templates\?routine=bin-night&project=42$/)
})

test('sign-in restores the project and Back focuses the routine browser', async ({
  page,
}) => {
  await mockApi(page)
  await page.goto(ROUTINE + '&project=42')
  await signIn(page)
  await expectSetup(page, /templates\?routine=bin-night&project=42$/)
  await expect(
    page.getByRole('dialog').getByText('Garden', { exact: true }),
  ).toBeVisible()
  await button(page, 'Back to routines').click()
  await expect(
    page
      .getByRole('dialog')
      .locator('[tabindex="-1"]')
      .filter({ has: page.getByPlaceholder('Search routines') })
      .last(),
  ).toBeFocused()
})

test('a signed-in visitor opens the setup directly', async ({ page }) => {
  const created = await mockApi(page)
  await page.goto('/login')
  await signIn(page)
  await expect(page).not.toHaveURL(/login/)
  await page.goto(ROUTINE)
  await expectSetup(page)
  expect(created).toEqual([])
})

test('an unknown routine shows the library and is not remembered', async ({
  page,
}) => {
  const created = await mockApi(page)
  await page.goto(ROUTINE)
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/templates?routine=__proto__')
  await expect(page).toHaveURL(/\/login$/)
  await signIn(page)
  await expect(page).toHaveURL(/templates\?routine=$/)
  await expect(page.getByText(/That routine isn.t available/)).toBeVisible()

  await page.goto('/templates?routine=%3Cscript%3E')
  await expect(page.getByText(/That routine isn.t available/)).toBeVisible()
  await expect(page.getByPlaceholder('Search routines')).toBeVisible()
  expect(created).toEqual([])
})
