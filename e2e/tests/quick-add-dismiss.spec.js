import { expect, test } from '@playwright/test'

/** Opens Quick Add with a typed title, once its matches are highlighted. */
const typeTitle = async (page, text) => {
  await page.goto('/e2e/fixtures/photo-task.html')
  const dialog = page.getByRole('dialog', { name: 'Create a task' })
  const title = dialog.locator('textarea').first()
  await title.pressSequentially(text)
  await expect(dialog.locator('[data-start]').first()).toBeVisible()
  const word = name => dialog.locator('[data-start]', { hasText: name })
  // Clicks land on the textarea over the words, as they do for a person.
  const tap = async (name, press = (x, y) => page.mouse.click(x, y)) => {
    const box = await word(name).boundingBox()
    await press(box.x + box.width / 2, box.y + box.height / 2)
  }
  const action = name => dialog.getByRole('button', { name })
  return { action, dialog, tap, title, word }
}
const dateChip = dialog => dialog.getByRole('button', { name: /^Due Date:/i })

test('a tapped word can be made just a word, and a date again', async ({
  page,
}) => {
  const { action, dialog, tap, title, word } = await typeTitle(
    page,
    'Call April',
  )
  await expect(dateChip(dialog)).toBeVisible()
  await expect(action('Not a date')).toHaveCount(0)

  await tap('April')
  await expect(action('Not a date')).toBeVisible()
  // The tap alone changes nothing.
  await expect(word('April')).toHaveClass(/highlight-date/)
  await expect(dateChip(dialog)).toBeVisible()

  await action('Not a date').click()
  await expect(action('Not a date')).toHaveCount(0)
  await expect(word('April')).not.toHaveClass(/highlight-date/)
  await expect(dateChip(dialog)).toHaveCount(0)
  await expect(title).toBeFocused()

  // It moves along with the text before it.
  await title.press('Home')
  await title.pressSequentially('Please ')
  await page.waitForTimeout(300)
  await expect(word('April')).not.toHaveClass(/highlight-date/)

  await tap('April')
  await action('Use as date').click()
  await expect(word('April')).toHaveClass(/highlight-date/)
  await expect(dateChip(dialog)).toBeVisible()
})

test('the created task keeps the word, and the next one starts fresh', async ({
  page,
}) => {
  const requests = []
  await page.route(/\/chores\/?(\?.*)?$/, async route => {
    if (route.request().method() !== 'POST') return route.fallback()
    requests.push(route.request().postDataJSON())
    await route.fulfill({ json: { res: { id: requests.length } } })
  })
  const { action, dialog, tap, title, word } = await typeTitle(
    page,
    'Call April on Monday',
  )
  await tap('April')
  await action('Not a date').click()
  await expect(word('Monday')).toHaveClass(/highlight-date/)
  await title.press('End')
  // Enter comes before the text was read.
  await title.pressSequentially(' ok')
  await title.press('Enter')
  await expect(title).toHaveValue('')
  await expect.poll(() => requests.length).toBe(1)
  expect(requests[0].name).toBe('Call April ok')
  expect(new Date(requests[0].nextDueDate).getDay()).toBe(1)

  await title.pressSequentially('Call April')
  await expect(word('April')).toHaveClass(/highlight-date/)
  await expect(dateChip(dialog)).toBeVisible()
})

test('the keyboard reaches the action, and typing never shows it', async ({
  page,
}) => {
  const { action, dialog, title, word } = await typeTitle(page, 'Call April')
  await page.waitForTimeout(300)
  await expect(action('Not a date')).toHaveCount(0)

  await title.press('ArrowLeft')
  await expect(action('Not a date')).toBeVisible()
  await title.press('Escape')
  await expect(action('Not a date')).toHaveCount(0)
  await expect(dialog).toBeVisible()

  await title.press('ArrowLeft')
  await page.keyboard.press('Tab')
  await expect(action('Not a date')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(title).toBeFocused()
  await expect(word('April')).not.toHaveClass(/highlight-date/)

  await title.press('ArrowLeft')
  await expect(action('Use as date')).toBeVisible()
  // Changing the word makes it eligible again.
  await title.press('End')
  await title.press('Backspace')
  await expect(action(/date/)).toHaveCount(0)
  await title.pressSequentially('l')
  await expect(word('April')).toHaveClass(/highlight-date/)
  await expect(action('Not a date')).toHaveCount(0)
})

test('the action and the suggestions are never open together', async ({
  page,
}) => {
  const { action, tap, title } = await typeTitle(page, 'April !')
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  await title.press('ArrowDown')
  await expect(action('Not a date')).toHaveCount(0)
  await tap('April')
  await expect(action('Not a date')).toBeVisible()
  await expect(menu).toHaveCount(0)
  await title.press('End')
  await title.press('Backspace')
  await title.pressSequentially('!')
  await expect(menu).toBeVisible()
  await expect(action('Not a date')).toHaveCount(0)
})

for (const dir of ['ltr', 'rtl']) {
  test(`on a phone the action is easy to hit and in view (${dir})`, async ({
    browser,
  }, testInfo) => {
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
      viewport: { height: 700, width: 360 },
    })
    const page = await context.newPage()
    const { action, tap, word } = await typeTitle(
      page,
      'Pay the rent for the flat tomorrow',
    )
    await page.evaluate(value => {
      document.documentElement.dir = value
      document.body.dir = value
    }, dir)
    await tap('tomorrow', (x, y) => page.touchscreen.tap(x, y))
    const button = action('Not a date')
    await expect(button).toBeVisible()
    const box = await button.boundingBox()
    const target = await word('tomorrow').boundingBox()
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
    expect(box.y).toBeGreaterThanOrEqual(target.y + target.height - 1)
    expect(
      await button.evaluate(node => getComputedStyle(node).animationName),
    ).toBe('none')
    await page.screenshot({ path: testInfo.outputPath(`phone-${dir}.png`) })
    await button.tap()
    await expect(word('tomorrow')).not.toHaveClass(/highlight-date/)
    await context.close()
  })
}
