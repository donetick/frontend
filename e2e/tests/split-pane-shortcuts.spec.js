import { expect, test } from '@playwright/test'

const selectedText = page =>
  page.evaluate(() => window.getSelection().toString())

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name === 'mobile',
    'The split view is desktop only',
  )
  await page.setViewportSize({ height: 900, width: 1600 })
  await page.goto('/e2e/fixtures/split-pane-shortcuts.html')
  await expect(page.getByText('List heading')).toBeVisible()
})

test('Select All goes to the side of the split view in use', async ({
  page,
}) => {
  const selections = page.getByTestId('selections')
  await page.keyboard.press('ControlOrMeta+a')
  await expect(selections).toHaveText('1')

  // Opening a task, even from the list, moves the keyboard to it.
  await page.getByRole('link', { name: 'Open task' }).click()
  await expect(page.getByText('Task body')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+a')
  await expect(selections).toHaveText('1')
  expect(await selectedText(page)).toContain('Task body')
  expect(await selectedText(page)).toContain('Due today')
  expect(await selectedText(page)).not.toContain('List heading')

  await page.getByText('List heading').click()
  await page.keyboard.press('ControlOrMeta+a')
  await expect(selections).toHaveText('2')
})

test('Select All in the task title selects only the title', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Open task' }).click()
  await page.getByText('Task title').click()
  await page.keyboard.press('ControlOrMeta+a')
  expect((await selectedText(page)).trim()).toBe('Task title')
  await expect(page.getByTestId('selections')).toHaveText('0')
})

test('the task in the pane has its own shortcuts and hints', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Open task' }).click()
  const completions = page.getByTestId('completions')
  const hint = page.getByText(/^(Ctrl|⌘) \+ Enter$/)
  await expect(completions).toHaveText('0')

  await page.keyboard.down('Control')
  await expect(hint).toBeVisible()
  await expect(page.getByText('Esc', { exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(completions).toHaveText('1')
  await page.keyboard.up('Control')
  await expect(hint).toBeHidden()

  // Not while typing, nor from the list's side.
  await page.getByText('Task title').click()
  await page.keyboard.press('Control+Enter')
  await page.getByText('List heading').click()
  await page.keyboard.press('Control+Enter')
  await expect(completions).toHaveText('1')
})

test('an open dialog keeps shortcuts from the page behind it', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Open task' }).click()
  await page.getByRole('button', { name: 'Open sheet' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Control+Enter')
  await expect(page.getByTestId('completions')).toHaveText('0')

  // The first Escape closes only the dialog, the next one the pane.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Task body')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Task body')).toBeHidden()
})

test('labels cannot be selected, but task text and fields can', async ({
  page,
}) => {
  await page.getByRole('link', { name: 'Open task' }).click()

  await page.getByText('Due today').dblclick()
  expect((await selectedText(page)).trim()).toBe('')

  await page.getByText('Task body').dblclick()
  expect((await selectedText(page)).trim()).not.toBe('')

  // Clicking a label still clears what was selected.
  await page.getByText('Due today').click()
  expect((await selectedText(page)).trim()).toBe('')

  const note = page.getByRole('textbox', { name: 'Note', exact: true })
  await note.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('New note')
  await expect(note).toHaveValue('New note')
})
