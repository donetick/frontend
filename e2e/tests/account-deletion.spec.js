import { expect, test } from '@playwright/test'

const TOKEN = 'aB-_secret9='
const LINK = `/account/delete#token=${TOKEN}`
const DELETED = { json: { success: true } }
const CIRCLES = {
  circlesLeft: [{ circleId: 1, circleName: 'Home', memberCount: 2 }],
  requiresTransfer: true,
  success: false,
}
const HTML = { body: '<!doctype html>', contentType: 'text/html' }

const SIGNED_OUT = { json: {}, status: 401 }
const SIGNED_IN = { json: { res: [] } }

/** Answers the API from `handlers`, and everything else with `other`. */
const mockAPI = async (page, handlers, other = SIGNED_OUT) => {
  const calls = []
  await page.route(/\/api\/v1\//, async route => {
    const request = route.request()
    const headers = {
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': '*',
      'access-control-allow-origin': new URL(page.url()).origin,
    }
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ headers, status: 204 })
    }
    const path = new URL(request.url()).pathname.split('/api/v1')[1]
    calls.push({
      auth: await request.headerValue('authorization'),
      body: request.postData(),
      path,
    })
    const answer = handlers[path] ?? other
    if (answer === 'offline') return route.abort()
    return route.fulfill({ ...answer, headers })
  })
  return path => calls.filter(call => call.path === path)
}

const CONFIRM = '/auth/account-deletion/confirm'
const signIn = page =>
  page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', 'true')
    localStorage.setItem('token', 'jwt')
    localStorage.setItem('token_expiry', '2099-01-01T00:00:00Z')
  })
const confirmDeletion = async page => {
  await page.getByRole('textbox').fill('DELETE')
  await page.getByRole('button', { name: 'Delete account' }).click()
}

test.describe('emailed link page', () => {
  test('signed out: deletes only after typing DELETE, and hides the token', async ({
    page,
  }) => {
    const logs = []
    page.on('console', message => logs.push(message.text()))
    const requests = []
    page.on('request', request => requests.push(request.url()))
    const calls = await mockAPI(page, { [CONFIRM]: DELETED })
    await page.goto(LINK)

    const submit = page.getByRole('button', { name: 'Delete account' })
    await expect(submit).toBeDisabled()
    await expect(page).toHaveURL(/\/account\/delete$/)
    await page.getByRole('textbox').fill('delete')
    await expect(submit).toBeDisabled()
    await page.getByRole('textbox').press('Enter')
    expect(calls(CONFIRM)).toHaveLength(0)

    await confirmDeletion(page)
    await expect(
      page.getByRole('heading', { name: 'Account deleted' }),
    ).toBeVisible()
    expect(calls(CONFIRM)).toHaveLength(1)
    expect(JSON.parse(calls(CONFIRM)[0].body)).toEqual({
      confirmation: 'DELETE',
      token: TOKEN,
    })
    expect(calls(CONFIRM)[0].auth).toBeNull()

    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
    )
    for (const text of [stored, ...logs, ...requests]) {
      expect(text).not.toContain('secret9')
    }
  })

  test('without a token it asks for the email link again', async ({ page }) => {
    await mockAPI(page, {})
    await page.goto('/account/delete')
    await expect(
      page.getByText('Open the link from your email again.'),
    ).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveCount(0)

    await page.goto(LINK)
    await expect(page.getByRole('textbox')).toBeVisible()
    await expect(page).toHaveURL(/\/account\/delete$/)
  })

  for (const [name, answer, text] of [
    ['400', { json: {}, status: 400 }, "This link doesn't work"],
    ['409', { json: CIRCLES, status: 409 }, 'You own Home.'],
    ['500', { json: {}, status: 500 }, "this link can't be used again"],
  ]) {
    test(`${name} ends with a way to get a new link`, async ({ page }) => {
      await mockAPI(page, { [CONFIRM]: answer })
      await page.goto(LINK)
      await confirmDeletion(page)
      await expect(page.getByText(text)).toBeVisible()
      await expect(page.getByText('To get a new link')).toBeVisible()
      await expect(page.getByRole('textbox')).toHaveCount(0)
    })
  }

  for (const [name, answer, text] of [
    ['a rate limit', { json: {}, status: 429 }, 'Too many tries'],
    ['a dropped connection', 'offline', "Couldn't reach the server"],
    ['HTML from a server without the endpoint', HTML, 'Something went wrong'],
  ]) {
    test(`${name} keeps the form for another try`, async ({ page }) => {
      const handlers = { [CONFIRM]: answer }
      await mockAPI(page, handlers)
      await page.goto(LINK)
      await confirmDeletion(page)
      await expect(page.getByRole('alert')).toContainText(text)
      handlers[CONFIRM] = DELETED
      await page.getByRole('button', { name: 'Delete account' }).click()
      await expect(
        page.getByRole('heading', { name: 'Account deleted' }),
      ).toBeVisible()
    })
  }

  test('signs out the deleted account and stays on the final screen', async ({
    page,
  }) => {
    await signIn(page)
    const handlers = {
      [CONFIRM]: DELETED,
      '/users/profile': { json: { res: { id: 1, username: 'sam' } } },
    }
    await mockAPI(page, handlers, SIGNED_IN)
    await page.goto(LINK)
    await page.getByRole('textbox').fill('DELETE')
    handlers['/users/profile'] = { json: {}, status: 401 }
    await page.getByRole('button', { name: 'Delete account' }).click()
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('token')))
      .toBeNull()
    await expect(
      page.getByRole('heading', { name: 'Account deleted' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('leaves a different account signed in', async ({ page }) => {
    await signIn(page)
    const calls = await mockAPI(
      page,
      {
        [CONFIRM]: DELETED,
        '/users/profile': { json: { res: { id: 2, username: 'alex' } } },
      },
      SIGNED_IN,
    )
    await page.goto(LINK)
    await expect(page.getByRole('textbox')).toBeVisible()
    const before = calls('/users/profile').length
    await confirmDeletion(page)
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled()
    expect(calls('/users/profile').length).toBeGreaterThan(before)
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBe('jwt')
    expect(calls('/auth/logout')).toHaveLength(0)
  })

  test('an expired session does not take the page away', async ({ page }) => {
    await signIn(page)
    const calls = await mockAPI(page, { [CONFIRM]: DELETED })
    await page.goto(LINK)
    await expect.poll(() => calls('/auth/logout').length).toBeGreaterThan(0)
    await confirmDeletion(page)
    await expect(
      page.getByRole('heading', { name: 'Account deleted' }),
    ).toBeVisible()
  })
})

test.describe('deletion dialog', () => {
  const REQUEST = '/users/delete/request'
  const open = (page, provider) =>
    page.goto(`/e2e/fixtures/account-deletion.html?provider=${provider}`)
  const send = page =>
    page.getByRole('button', { name: 'Email me a link' }).click()

  test('password accounts still confirm with their password', async ({
    page,
  }) => {
    await mockAPI(page, {})
    await open(page, 0)
    await expect(page.getByPlaceholder('Enter your password')).toBeVisible()
    await expect(page.getByText('Forgot your password?')).toBeVisible()
  })

  for (const provider of [1, 2, 3]) {
    test(`provider ${provider} is emailed a link`, async ({ page }) => {
      const calls = await mockAPI(page, { [REQUEST]: { json: {} } })
      await open(page, provider)
      await expect(page.getByText('Photos and files')).toBeVisible()
      await expect(page.locator('input')).toHaveCount(0)
      await send(page)
      await expect(page.getByText('Check your inbox')).toBeVisible()
      await expect(
        page.getByText('We sent a link to sam@example.com.'),
      ).toBeVisible()
      await expect(page.getByText(/30 minutes/)).toBeVisible()
      await page.getByRole('button', { name: 'Send again' }).click()
      await expect(page.getByText('We sent a new link.')).toBeVisible()
      expect(calls(REQUEST)).toHaveLength(2)
    })
  }

  for (const [name, answer, text] of [
    ['400', { json: {}, status: 400 }, 'no email address'],
    ['404', { json: {}, status: 404 }, 'needs to be updated'],
    ['HTML from an older server', HTML, 'needs to be updated'],
    ['409', { json: CIRCLES, status: 409 }, 'new owner first: Home.'],
    [
      'the rate limit',
      { json: { message: 'x' }, status: 429 },
      'Too many tries',
    ],
    ['500', { json: {}, status: 500 }, "Couldn't send the link"],
    ['a dropped connection', 'offline', "Couldn't send the link"],
  ]) {
    test(`${name} is explained without claiming an email was sent`, async ({
      page,
    }) => {
      await mockAPI(page, { [REQUEST]: answer })
      await open(page, 2)
      await send(page)
      await expect(page.getByRole('alert')).toContainText(text)
      await expect(page.getByText('Check your inbox')).toHaveCount(0)
    })
  }

  test('a link sent moments ago shows the inbox step', async ({ page }) => {
    await mockAPI(page, { [REQUEST]: { json: { error: 'x' }, status: 429 } })
    await open(page, 2)
    await send(page)
    await expect(page.getByText('Check your inbox')).toBeVisible()
    await expect(page.getByText('We just sent you a link.')).toBeVisible()
  })

  test('403 falls back to the password flow', async ({ page }) => {
    await mockAPI(page, { [REQUEST]: { json: {}, status: 403 } })
    await open(page, 2)
    await send(page)
    await expect(page.getByPlaceholder('Enter your password')).toBeVisible()
  })
})
