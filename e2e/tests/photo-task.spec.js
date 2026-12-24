import { expect, test } from '@playwright/test'

const FOUND = {
  description: 'Account 4471-02\nPay at example.com/pay <online>',
  dueDate: '2030-05-02',
  taskName: 'Pay water bill',
}
const OCR = `
  const createWorker = async (_lang, _mode, { logger }) => ({
    recognize: async () => {
      logger({ progress: 1, status: 'recognizing text' })
      return { data: { text: 'Water bill, due May 2' } }
    },
    terminate: async () => {},
  })
  export { createWorker }
  export default { createWorker }
`

/** Opens Quick Add and picks a photo; `calls` lists what storage was asked. */
const pickPhoto = async (page, { plan = 'plus', title } = {}) => {
  const calls = []
  await page.route(/\/deps\/tesseract__js\.js/, route =>
    route.fulfill({ body: OCR, contentType: 'text/javascript' }),
  )
  // Photos are compressed in a worker that loads this from a CDN.
  await page.context().route(/cdn\.jsdelivr\.net/, route =>
    route.fulfill({
      contentType: 'text/javascript',
      path: '../node_modules/browser-image-compression/dist/browser-image-compression.js',
    }),
  )
  await page.route(/\/assets\/chore/, async route => {
    const method = route.request().method()
    if (method === 'OPTIONS') return route.fallback()
    calls.push(method)
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json:
        method === 'POST'
          ? {
              file_name: 'bill.jpg',
              path: 'drafts/bill.jpg',
              sign: '/bill.jpg',
            }
          : {},
    })
  })
  await page.goto(`/e2e/fixtures/photo-task.html?plan=${plan}`)
  const dialog = page.getByRole('dialog', { name: 'Create a task' })
  if (title) await dialog.locator('textarea').first().fill(title)
  const buffer = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 300
      canvas.height = 400
      const context = canvas.getContext('2d')
      context.fillStyle = '#f4f7fa'
      context.fillRect(0, 0, 300, 400)
      context.fillStyle = '#1f4e79'
      context.font = 'bold 34px sans-serif'
      context.fillText('Water bill', 30, 70)
      context.fillRect(30, 100, 240, 6)
      return canvas.toDataURL('image/png').split(',')[1]
    }),
    'base64',
  )
  await dialog
    .locator('input[type=file][accept="image/*"]')
    .setInputFiles({ buffer, mimeType: 'image/png', name: 'bill.png' })
  await expect(dialog.getByText('Finding the task…')).toBeVisible()
  return { calls, dialog, title: dialog.locator('textarea').first() }
}
const answer = (page, task) =>
  page.evaluate(value => window.answerPhoto(value), task)
const review = dialog =>
  dialog.getByRole('region', { name: 'Details from your photo' })
const keep = dialog =>
  dialog.getByRole('checkbox', { name: 'Keep photo as attachment' })

test('the form stays put and usable while a photo is read', async ({
  page,
}, testInfo) => {
  const { dialog, title } = await pickPhoto(page)
  await expect(dialog.locator('header')).toContainText('Finding the task…')
  await page.screenshot({ path: testInfo.outputPath('reading.png') })
  await title.fill('My own title')
  await answer(page, FOUND)
  await expect(review(dialog)).toBeVisible()
  await expect(title).toHaveValue('My own title')
  await expect(
    dialog.getByRole('button', { name: 'Replace with suggestion' }),
  ).toBeVisible()
})

test('nothing is filled in until the suggestion is used', async ({
  page,
}, testInfo) => {
  const { calls, dialog, title } = await pickPhoto(page)
  await answer(page, FOUND)
  await expect(review(dialog)).toContainText('Pay water bill')
  await expect(title).toHaveValue('')
  await expect(keep(dialog)).toBeEnabled()
  await expect(keep(dialog)).toBeChecked()
  await page.waitForTimeout(400)
  await page.screenshot({ path: testInfo.outputPath('found.png') })

  await dialog.getByRole('button', { name: 'Use suggestion' }).click()
  await expect(review(dialog)).toBeHidden()
  await expect(title).toHaveValue('Pay water bill')
  // Each line is kept, and markup in a photo is only ever text.
  await expect(dialog.locator('.ql-editor p')).toHaveText([
    'Account 4471-02',
    'Pay at example.com/pay <online>',
  ])
  await expect(dialog.getByRole('button', { name: 'bill.jpg' })).toBeVisible()
  expect(calls).toEqual(['POST'])
  await page.screenshot({ path: testInfo.outputPath('used.png') })
})

test('the photo can go while the suggestion is used', async ({ page }) => {
  const { calls, dialog, title } = await pickPhoto(page)
  await answer(page, FOUND)
  await expect(keep(dialog)).toBeEnabled()
  await keep(dialog).click()
  await expect(keep(dialog)).toBeEnabled()
  await expect(keep(dialog)).not.toBeChecked()
  expect(calls).toEqual(['POST', 'DELETE'])
  await dialog.getByRole('button', { name: 'Use suggestion' }).click()
  await expect(title).toHaveValue('Pay water bill')
  await expect(dialog.getByRole('button', { name: 'bill.jpg' })).toHaveCount(0)
})

test('the photo can stay without the suggestion', async ({ page }) => {
  const { calls, dialog, title } = await pickPhoto(page)
  await answer(page, FOUND)
  await expect(keep(dialog)).toBeEnabled()
  // Off and on again stores it again.
  await keep(dialog).click()
  await expect(keep(dialog)).toBeEnabled()
  await keep(dialog).click()
  await expect(keep(dialog)).toBeEnabled()
  await expect(keep(dialog)).toBeChecked()
  expect(calls).toEqual(['POST', 'DELETE', 'POST'])
  await dialog.getByRole('button', { exact: true, name: 'Dismiss' }).click()
  await expect(title).toHaveValue('')
  await expect(dialog.getByRole('button', { name: 'bill.jpg' })).toBeVisible()
})

test('reading can be stopped and an answer that comes later is ignored', async ({
  page,
}) => {
  const { dialog } = await pickPhoto(page)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await answer(page, FOUND)
  await expect(dialog.getByRole('button', { name: 'bill.jpg' })).toBeVisible()
  await expect(review(dialog)).toHaveCount(0)
})

test('a failed photo can be tried again', async ({ page }, testInfo) => {
  const { dialog } = await pickPhoto(page)
  await page.evaluate(() => window.failPhoto())
  await expect(review(dialog)).toContainText("Couldn't read this photo")
  await page.screenshot({ path: testInfo.outputPath('failed.png') })
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(dialog.getByText('Finding the task…')).toBeVisible()
  await answer(page, FOUND)
  await expect(review(dialog)).toContainText('Pay water bill')
})

test('without Plus there is no photo to keep', async ({ page }) => {
  const { calls, dialog } = await pickPhoto(page, { plan: 'free' })
  await answer(page, { description: null, dueDate: null, taskName: null })
  await expect(review(dialog)).toContainText('Nothing found in the photo')
  await expect(keep(dialog)).toHaveCount(0)
  expect(calls).toEqual([])
})
