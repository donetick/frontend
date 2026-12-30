import { expect, test } from '@playwright/test'

const TRIGGER = {
  frequencyType: 'trigger',
  thingChore: { condition: 'gte', thingId: 1, triggerState: '30' },
}

const open = async (page, { task, ...params } = {}) => {
  const search = new URLSearchParams({
    ...params,
    ...(task && { task: JSON.stringify(task) }),
  })
  await page.goto(`/e2e/fixtures/schedule.html?${search}`)
  await expect(page.getByRole('dialog')).toBeVisible()
}
const pill = (page, name) => page.getByRole('checkbox', { exact: true, name })
const button = (page, name) => page.getByRole('button', { name })
const done = page =>
  page.getByRole('button', { exact: true, name: 'Done' }).click()
const saved = async page =>
  JSON.parse((await page.getByTestId('saved').textContent()) || 'null')

test('a day and a time are saved together with Done', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('status')).toHaveText('No due date')
  await pill(page, 'Tomorrow').click()
  await button(page, /^Time/).click()
  await pill(page, '6:00 PM').click()
  await expect(page.getByRole('status')).toContainText('6:00 PM')
  expect(await saved(page)).toBeNull()
  await done(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const due = new Date((await saved(page)).nextDueDate)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  expect(due.toDateString()).toBe(tomorrow.toDateString())
  expect(due.getHours()).toBe(18)
})

test('Cancel drops what was picked', async ({ page }) => {
  await open(page)
  await pill(page, 'Tomorrow').click()
  await button(page, 'Cancel').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await saved(page)).toBeNull()
})

test('a date replaces the Thing a task waited for', async ({ page }) => {
  await open(page, { task: TRIGGER })
  await expect(page.getByRole('status')).toHaveText(
    'When Dishwasher loads is at least 30',
  )
  await pill(page, 'Tomorrow').click()
  await expect(button(page, /^Repeat/).last()).toContainText("Doesn't repeat")
  await done(page)
  expect(await saved(page)).toMatchObject({
    frequencyType: 'once',
    thingChore: null,
  })
})

test('a trigger opens on its Thing, and another starts over', async ({
  page,
}) => {
  await open(page, { sheet: 'repeat', task: TRIGGER })
  await expect(button(page, /Dishwasher loads/)).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await button(page, /Washing machine/).click()
  await done(page)
  await expect(page.getByRole('alert')).toHaveText(
    'Enter a value for Washing machine',
  )
  await button(page, /Vacation mode/).click()
  await expect(pill(page, 'Turns on')).toBeChecked()
  await done(page)
  expect((await saved(page)).thingChore).toEqual({
    condition: '',
    thingId: 2,
    triggerState: 'true',
  })
})

test('without Things there is a way to make one', async ({ page }) => {
  await open(page, { sheet: 'repeat', task: TRIGGER, things: 'none' })
  await expect(page.getByRole('link', { name: 'Go to Things' })).toBeVisible()
  await expect(
    page.getByRole('button', { exact: true, name: 'Done' }),
  ).toHaveCount(0)
})

test('finishing a task can take from a number', async ({ page }) => {
  await open(page, { sheet: 'completion' })
  await button(page, 'Change a Thing').click()
  await page.getByRole('combobox', { name: 'Thing' }).click()
  await page.getByRole('option', { name: 'Dishwasher loads' }).click()
  await page.getByRole('combobox', { name: 'Action' }).click()
  await page.getByRole('option', { name: 'Take away' }).click()
  await expect(page.getByRole('combobox', { name: 'Action' })).toHaveText(
    'Take away',
  )
  const amount = page.getByRole('spinbutton', { name: 'Amount' })
  await amount.fill('')
  await expect(page.getByRole('button', { name: 'Done' })).toBeDisabled()
  await amount.fill('3')
  await done(page)
  expect((await saved(page)).completionActions).toEqual([
    { operation: 'add', thingId: 1, value: '-3' },
  ])
})

test('adaptive reminders work alone and can be turned off without losing routing', async ({
  page,
}) => {
  const routing = { circleGroup: true, circleGroupID: 7 }
  const task = {
    frequencyType: 'adaptive',
    nextDueDate: '2030-01-03T18:00:00Z',
    notificationMetadata: routing,
  }
  const toggle = page.getByRole('switch', { name: 'Adaptive early reminder' })
  await open(page, { sheet: 'reminders', task })
  await expect(toggle).not.toBeChecked()
  await toggle.press('Space')
  await expect(toggle).toBeChecked()
  await done(page)
  expect(await saved(page)).toEqual({
    notification: true,
    notificationMetadata: { ...routing, adaptiveReminder: true, templates: [] },
  })

  // The API omits empty fixed templates.
  await open(page, {
    sheet: 'reminders',
    task: {
      ...task,
      notification: true,
      notificationMetadata: { ...routing, adaptiveReminder: true },
    },
  })
  await expect(toggle).toBeChecked()
  await expect(page.getByText('No fixed reminders')).toBeVisible()
  await pill(page, '1 hour before').click()
  await toggle.click()
  await done(page)
  expect(await saved(page)).toEqual({
    notification: true,
    notificationMetadata: {
      ...routing,
      adaptiveReminder: false,
      templates: [{ unit: 'h', value: -1 }],
    },
  })
})

test('adaptive early reminders follow the advanced reminder paywall', async ({
  page,
}) => {
  await open(page, {
    sheet: 'reminders',
    plan: 'free',
    task: { frequencyType: 'adaptive' },
  })
  await page.getByRole('switch', { name: 'Adaptive early reminder' }).click()
  await expect(
    page
      .getByRole('dialog', { name: 'Upgrade to Plus' })
      .getByText(/Reminders before and after/),
  ).toBeVisible()
})
