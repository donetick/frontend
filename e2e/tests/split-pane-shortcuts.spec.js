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
  const hint = page.getByText('Enter', { exact: true })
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

test('holding Ctrl alone lists the shortcuts until it is released', async ({
  page,
}) => {
  const now = new Date()
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 1000))
  const panel = page.getByRole('region', { name: 'Keyboard shortcuts' })
  const hold = async () => {
    await page.keyboard.down('Control')
    await page.clock.runFor(1600)
  }

  await page.keyboard.down('Control')
  await page.clock.runFor(1499)
  await expect(panel).toBeHidden()
  await page.clock.runFor(1)
  await expect(panel).toBeVisible()
  await page.clock.resume()
  await expect(panel.getByText('Select several')).toBeVisible()
  await page.keyboard.up('Control')
  await expect(panel).toBeHidden()

  // Using a shortcut or clicking is not a request for help.
  await page.keyboard.down('Control')
  await page.keyboard.press('b')
  await page.clock.runFor(1600)
  await expect(panel).toBeHidden()
  await page.keyboard.up('Control')
  await page.keyboard.down('Control')
  await page.getByText('List heading').click()
  await page.clock.runFor(1600)
  await expect(panel).toBeHidden()
  await page.keyboard.up('Control')

  // It lists what the side in use can do.
  await page.getByRole('link', { name: 'Open task' }).click()
  await expect(page.getByText('Task body')).toBeVisible()
  await hold()
  await expect(panel.getByText('Mark as done')).toBeVisible()
  await expect(panel.getByText('Select several')).toBeHidden()

  // Hidden for the rest of the session.
  await panel.getByRole('button', { name: 'Hide for now' }).click()
  await expect(panel).toBeHidden()
  await page.keyboard.up('Control')
  await hold()
  await expect(panel).toBeHidden()
  await page.keyboard.up('Control')
})

test('Ctrl+/ keeps the shortcuts open until they are closed', async ({
  page,
}) => {
  const panel = page.getByRole('region', { name: 'Keyboard shortcuts' })
  await page.getByRole('link', { name: 'Open task' }).click()
  await expect(page.getByText('Task body')).toBeVisible()

  await page.keyboard.press('Control+/')
  await expect(panel).toBeVisible()
  await expect(panel).toBeFocused()

  // Esc closes the list of shortcuts, then the task.
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(page.getByText('Task body')).toBeVisible()

  await page.keyboard.press('Control+/')
  await expect(panel).toBeVisible()
  await page.keyboard.press('Control+/')
  await expect(panel).toBeHidden()

  await page.keyboard.press('Control+/')
  await panel.getByRole('button', { name: 'Close' }).click()
  await expect(panel).toBeHidden()

  // Closing it is not asking to stop the hold.
  await page.keyboard.down('Control')
  await expect(panel).toBeVisible()
  await page.keyboard.up('Control')
  await expect(panel).toBeHidden()
})

test('Ctrl+Z does what the newest Undo button does', async ({ page }) => {
  const log = page.getByTestId('log')
  const finish = page.getByRole('button', { name: 'Finish a task' })
  await finish.click()
  await expect(page.getByText('Task done')).toBeVisible()

  // Typing keeps its own undo.
  await page.getByLabel('Search').fill('dishes')
  await page.keyboard.press('Control+z')
  await expect(log).toHaveText('')

  await page.getByText('List heading').click()
  await page.keyboard.press('Control+z')
  await expect(log).toHaveText('undone')
  await page.keyboard.press('Control+z')
  await expect(page.getByText('Task done')).toBeHidden()
  await expect(log).toHaveText('undone')

  // The confirmation closes by itself.
  await expect(page.getByText('Task is back')).toBeVisible()
  await expect(page.getByText('Task is back')).toBeHidden({ timeout: 7000 })
})

test('Esc clears the search, and Cut stays Cut', async ({ page }) => {
  const search = page.getByLabel('Search')
  await search.fill('dishes')
  await page.getByText('List heading').click()
  await page.keyboard.press('Control+x')
  await expect(search).toHaveValue('dishes')
  await page.keyboard.press('Escape')
  await expect(search).toHaveValue('')
})

test('deleting takes Ctrl+Delete, then Ctrl+Enter', async ({ page }) => {
  const log = page.getByTestId('log')
  const dialog = page.getByRole('alertdialog')
  await page.getByRole('button', { name: 'Select a task' }).click()

  await page.getByLabel('Search').focus()
  await page.keyboard.press('Control+Backspace')
  await expect(dialog).toBeHidden()

  await page.getByText('List heading').click()
  await page.keyboard.press('Control+Backspace')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(log).toHaveText('kept')
  await expect(dialog).toBeHidden()

  await page.keyboard.press('Control+Delete')
  await expect(dialog).toBeVisible()
  // A dialog takes the keyboard just after it shows.
  await expect(async () => {
    await page.keyboard.press('Control+Enter')
    await expect(log).toHaveText('deleted', { timeout: 200 })
  }).toPass()
})

test('closing a task returns to the original list entry', async ({ page }) => {
  await page.getByRole('link', { name: 'Open task' }).click()
  await expect(page).toHaveURL(/\/chores\/1$/)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page).toHaveURL(/\/chores\?project=12$/)
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
  await page.goForward()
  await expect(page.getByText('Task body')).toBeVisible()
})
