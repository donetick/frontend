import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 0, 4, 13))
  await page.goto('/e2e/fixtures/template-library.html')
})

async function captureTasks(page) {
  const tasks = []
  await page.route('**/chores/', async route => {
    tasks.push(route.request().postDataJSON())
    await route.fulfill({ json: { res: tasks.length } })
  })
  return tasks
}

test('the complete library is browsable, with filters and edits retained on back', async ({
  page,
}) => {
  await expect(
    page.getByRole('button', { name: /See routine Weekly home reset/ }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Digital security/ }),
  ).toBeVisible()
  await page.getByRole('combobox', { name: 'Category' }).click()
  await page.getByRole('option', { name: 'Pets', exact: true }).click()
  await page.getByPlaceholder('Search routines').fill('litter')
  const row = page.getByRole('button', { name: /Pet care/ })
  await row.click()
  await page.getByRole('button', { name: 'Litter box', exact: true }).click()
  await expect(
    page.getByRole('checkbox', { name: 'Scoop the litter box' }),
  ).toBeChecked()
  await page.getByRole('textbox', { name: 'Pet name' }).fill('Olive')
  await page.getByRole('button', { name: 'Back to routines' }).click()
  await expect(row).toBeFocused()
  await expect(page.getByPlaceholder('Search routines')).toHaveValue('litter')
  await row.click()
  await expect(page.getByRole('textbox', { name: 'Pet name' })).toHaveValue(
    'Olive',
  )
  await expect(
    page.getByRole('checkbox', { name: 'Scoop the litter box' }),
  ).toBeChecked()
})

test('moving pickup moves the previous evening, including optional tasks and time edits', async ({
  page,
}) => {
  const tasks = await captureTasks(page)
  await page.getByRole('button', { name: /Trash and recycling/ }).click()
  const pickup = page.getByRole('group', { name: 'Pickup days' })
  await pickup.getByRole('button', { name: 'Monday' }).click()
  await pickup.getByRole('button', { name: 'Wednesday' }).click()
  await page.getByRole('button', { name: 'Compost', exact: true }).click()
  await page
    .getByRole('button', { name: /Choose steps for Put the trash bin out/ })
    .click()
  await page.getByRole('checkbox', { name: 'Replace liners' }).click()
  const schedule = page.getByRole('button', {
    name: /Change schedule for Put the trash bin out/,
  })
  await expect(schedule).toHaveAccessibleName(/Sunday.*Today.*8:00 PM/)
  await schedule.click()
  await page.getByLabel('Time for Put the trash bin out').fill('19:30')
  await expect(schedule).toHaveAccessibleName(/7:30 PM/)
  await page.getByRole('button', { name: 'Add routine · 4 tasks' }).click()
  await expect(page.getByText('Your routine is ready')).toBeVisible()
  expect(tasks.map(t => t.nextDueDate)).toEqual(
    [
      new Date(2026, 0, 4, 19, 30),
      new Date(2026, 0, 4, 20),
      new Date(2026, 0, 5, 17),
      new Date(2026, 0, 4, 20),
    ].map(date => date.toISOString()),
  )
  expect(tasks[0].subTasks.map(step => step.name)).toEqual([
    'Empty small bins',
    'Roll the bin to the curb',
  ])
  expect(tasks.every(t => !t.notification)).toBe(true)
  await page.getByRole('button', { name: 'Add another routine' }).click()
  await expect(page.getByPlaceholder('Search routines')).toBeVisible()
})

test('personalize a weekday routine and keep it undated', async ({ page }) => {
  const tasks = await captureTasks(page)
  await page.getByRole('button', { name: /Morning routine/ }).click()
  const mornings = page.getByRole('group', { name: 'Mornings' })
  await mornings.getByRole('button', { name: 'Saturday' }).click()
  await mornings.getByRole('button', { name: 'Sunday' }).click()
  await page.getByRole('button', { name: /Suggested schedule/ }).click()
  await page.getByRole('button', { name: /^No due date/ }).click()
  await page
    .getByRole('button', { name: /Change schedule for Make breakfast/ })
    .click()
  await page
    .getByRole('group', { name: 'Weekday for Make breakfast' })
    .getByRole('button', { name: 'Friday' })
    .click()
  await page
    .getByRole('textbox', { name: 'Add a task' })
    .fill('Water the herbs')
  await page.getByRole('textbox', { name: 'Add a task' }).press('Enter')
  await page.getByRole('button', { name: 'Add routine · 5 tasks' }).click()
  await expect(page.getByText('Your routine is ready')).toBeVisible()
  expect(tasks.every(t => t.nextDueDate === null)).toBe(true)
  expect(
    tasks.find(t => t.name === 'Make breakfast').frequencyMetadata.days,
  ).toHaveLength(4)
  expect(tasks[4].frequencyMetadata.days).toHaveLength(5)
  expect(new Date(tasks[4].frequencyMetadata.time).getHours()).toBe(7)
})

test('a custom start aligns weekday tasks and adding another reopens the full library', async ({
  page,
}) => {
  const tasks = await captureTasks(page)
  await page.getByPlaceholder('Search routines').fill('weekly home')
  await page.getByRole('button', { name: /Weekly home reset/ }).click()
  await page.getByRole('button', { name: /Suggested schedule/ }).click()
  await page
    .getByRole('button', { name: /Choose a start date and time/ })
    .click()
  const picker = page.getByRole('dialog', {
    name: 'Choose a start date and time',
  })
  await picker.getByRole('checkbox', { name: 'Tomorrow' }).click()
  await picker.getByRole('checkbox', { name: 'Morning' }).click()
  await picker.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Add routine · 5 tasks' }).click()
  await expect(page.getByText('Your routine is ready')).toBeVisible()
  expect(tasks.map(task => task.nextDueDate)).toEqual(
    [5, 6, 7, 8, 9].map(day => new Date(2026, 0, day, 9).toISOString()),
  )
  await page.getByRole('button', { name: 'Add another routine' }).click()
  await expect(page.getByPlaceholder('Search routines')).toHaveValue('')
  await expect(
    page.getByRole('button', { name: /See routine Weekly home reset/ }),
  ).toBeVisible()
})

test('a growing season adds annual setup and storage and splits the first round as previewed', async ({
  page,
}) => {
  const tasks = await captureTasks(page)
  await page.getByPlaceholder('Search routines').fill('lawn')
  await page.getByRole('button', { name: /Lawn care/ }).click()
  await expect(
    page.getByRole('button', { name: 'Add routine · 4 tasks' }),
  ).toBeVisible()
  await page.getByRole('combobox', { name: 'Time of year' }).click()
  await page.getByRole('option', { name: 'Part of the year' }).click()
  await page.getByRole('combobox', { name: 'From: Month' }).click()
  await page.getByRole('option', { name: 'April', exact: true }).click()
  const mow = page.getByRole('button', {
    name: /Change schedule for Mow the lawn/,
  })
  await expect(mow).toHaveAccessibleName(/Apr 4/)
  await page.getByRole('button', { name: /Take turns/ }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(
    page.getByRole('checkbox', { name: 'Split the first round of tasks' }),
  ).toBeChecked()
  await expect(page.getByText('Starts with Alex')).toHaveCount(3)
  await expect(page.getByText('Starts with Sam')).toHaveCount(3)
  await page.getByRole('button', { name: 'Add routine · 6 tasks' }).click()
  await expect(page.getByText('Your routine is ready')).toBeVisible()
  expect(tasks.map(t => t.assignedTo)).toEqual([1, 2, 1, 2, 1, 2])
  expect(tasks[0].assignmentRotation).toEqual({
    mode: 'default',
    order: [1, 2],
  })
  expect(tasks[0].frequencyMetadata.scheduleBounds.activePeriod).toEqual({
    type: 'seasonal',
    start: '04-01',
    end: '06-30',
  })
  expect(tasks[0].nextDueDate).toBe(new Date(2026, 3, 4, 10).toISOString())
  expect(tasks[4].nextDueDate).toBe(new Date(2026, 3, 1, 10).toISOString())
  expect(tasks[5].nextDueDate).toBe(new Date(2026, 5, 30, 10).toISOString())
  expect(tasks[5].frequencyMetadata.months).toEqual(['june'])
})

test('related jobs can start with one person and hand off weekly', async ({
  page,
}) => {
  const tasks = await captureTasks(page)
  await page.getByRole('button', { name: /Trash and recycling/ }).click()
  await page.getByRole('button', { name: /Take turns/ }).click()
  await page.getByRole('combobox').last().click()
  await page.getByRole('option', { name: 'Weekly, on a set day' }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(
    page.getByRole('checkbox', { name: 'Split the first round of tasks' }),
  ).not.toBeChecked()
  await expect(page.getByText('Starts with Alex')).toHaveCount(3)
  await page.getByRole('button', { name: 'Add routine · 3 tasks' }).click()
  await expect(page.getByText('Your routine is ready')).toBeVisible()
  for (const task of tasks) {
    expect(task.assignedTo).toBe(1)
    expect(task.assignStrategy).toBe('round_robin')
    expect(task.assignmentRotation).toEqual({
      mode: 'week',
      weekday: 'monday',
      order: [1, 2],
    })
  }
})

test('a private project clears the rotation while a task can stay year-round', async ({
  page,
}) => {
  const tasks = await captureTasks(page)
  await page.getByPlaceholder('Search routines').fill('lawn')
  await page.getByRole('button', { name: /Lawn care/ }).click()
  await page.getByRole('combobox', { name: 'Time of year' }).click()
  await page.getByRole('option', { name: 'Part of the year' }).click()
  const mow = page.getByRole('button', {
    name: /Change schedule for Mow the lawn/,
  })
  await mow.click()
  await page.getByRole('combobox', { name: 'Time of year' }).last().click()
  await page.getByRole('option', { name: 'All year', exact: true }).click()
  await expect(mow).toHaveAccessibleName(/All year/)
  await page.getByRole('button', { name: /Take turns/ }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByText('Starts with Sam')).toHaveCount(3)
  await page.getByRole('button', { name: /Default Project/ }).click()
  await page.getByRole('button', { name: /Private/ }).click()
  await expect(page.getByText('Starts with Sam')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Take turns/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add routine · 6 tasks' }).click()
  await expect(page.getByText('Your routine is ready')).toBeVisible()
  expect(tasks[0].frequencyMetadata.scheduleBounds).toBeUndefined()
  expect(tasks[1].frequencyMetadata.scheduleBounds.activePeriod.type).toBe(
    'seasonal',
  )
  for (const task of tasks) {
    expect(task.projectId).toBe(11)
    expect(task.assignedTo).toBe(1)
    expect(task.assignees).toEqual([{ userId: 1 }])
    expect(task.assignmentRotation).toBeNull()
  }
})
