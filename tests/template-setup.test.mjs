import assert from 'node:assert/strict'
import { test } from 'node:test'

import { taskTemplates } from '../src/data/taskTemplates.js'
import { buildImportPayload } from '../src/utils/taskImport/buildImportPayload.js'
import {
  createTemplateSetup,
  hasNameConflict,
  resolveTemplateSetup,
  scheduleTasks,
  templateTaskCount,
} from '../src/utils/taskImport/templateSetup.js'

const car = taskTemplates.find(({ id }) => id === 'car')
const titles = (setup, template = car) =>
  resolveTemplateSetup(template, setup).tasks.map(task => task.title)

test('every template resolves with its defaults and plain titles', () => {
  for (const template of taskTemplates) {
    const setup = createTemplateSetup(template)
    const { errors, tasks } = resolveTemplateSetup(template, setup)
    assert.deepEqual(errors, [], template.id)
    assert.equal(tasks.length, templateTaskCount(setup), template.id)
    for (const { title } of tasks) assert.doesNotMatch(title, /—|{{/)
  }
})

test('a name joins the title once it says something', () => {
  const setup = createTemplateSetup(car)
  assert.equal(titles({ ...setup, names: ['Civic'] })[0].slice(-8), ' — Civic')
  // Clearing the only name is not an error; there is nothing to tell apart.
  assert.deepEqual(titles({ ...setup, names: [' '] }), titles(setup))
})

test('several names cover custom tasks too, with no duplicates', () => {
  const setup = {
    ...createTemplateSetup(car),
    names: ['Car', 'Van'],
    customTasks: [{ id: 'x', title: 'Wax {{ it }}', repeat: 'every month' }],
  }
  const all = titles(setup)
  assert.equal(all.length, templateTaskCount(setup))
  assert.equal(new Set(all).size, all.length)
  assert.ok(all.includes('Wax {{ it }} — Van'))
})

test('names can become labels instead', () => {
  const { tasks } = resolveTemplateSetup(car, {
    ...createTemplateSetup(car),
    names: ['Civic'],
    nameAsLabel: true,
  })
  assert.ok(tasks.every(({ labels }) => labels[0] === 'Civic'))
  assert.doesNotMatch(tasks[0].title, /Civic/)
})

test('an edited schedule stays with its task when others are dropped', () => {
  const setup = createTemplateSetup(car)
  const { tasks } = resolveTemplateSetup(car, {
    ...setup,
    selected: [setup.selected[1]],
    repeats: { [setup.selected[1]]: 'every 2 weeks' },
  })
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].repeat.frequency, 2)
})

test('several names have to be filled in and different', () => {
  assert.equal(hasNameConflict({ names: [''] }), false)
  assert.equal(hasNameConflict({ names: ['Car', ''] }), true)
  assert.equal(hasNameConflict({ names: ['Car', 'car '] }), true)
  assert.equal(hasNameConflict({ names: ['Car', 'Van'] }), false)
})

test('reminders get a first due date at the next repeat', () => {
  const now = new Date(2026, 0, 5, 20) // A Monday evening.
  const due = repeat => {
    const { tasks } = resolveTemplateSetup(car, {
      ...createTemplateSetup(car),
      selected: [],
      customTasks: [{ id: 'x', title: 'Wash', repeat }],
    })
    return scheduleTasks(tasks, { now, withDueDates: true })[0].dueDate
  }
  for (const [repeat, month, day] of [
    ['every day', 0, 6],
    ['every monday', 0, 12],
    ['every tuesday', 0, 6],
    ['every 2 weeks', 0, 19],
    ['every 3 months', 3, 5],
    ['every 12 months', 12, 5],
  ])
    assert.equal(due(repeat), new Date(2026, month, day, 18).toISOString())
})

test('every template task can be reminded about', () => {
  const now = new Date()
  for (const template of taskTemplates) {
    const { tasks } = resolveTemplateSetup(
      template,
      createTemplateSetup(template),
    )
    for (const { dueDate } of scheduleTasks(tasks, {
      now,
      time: '00:00',
      withDueDates: true,
    }))
      assert.ok(new Date(dueDate) > now, template.id)
  }
})

test('reminders reach the payload only when they are on', () => {
  const [task] = scheduleTasks(
    resolveTemplateSetup(car, createTemplateSetup(car)).tasks,
    { withDueDates: true },
  )
  const context = {
    labelIds: [],
    projectId: 'default',
    userId: 1,
    who: {},
  }
  const reminders = [{ value: -1, unit: 'd' }]
  const on = buildImportPayload(task, { ...context, reminders })
  assert.equal(on.notification, true)
  assert.deepEqual(on.notificationMetadata, { templates: reminders })
  assert.equal(on.nextDueDate, task.dueDate)
  assert.equal(on.frequencyMetadata.time, task.dueDate)
  const off = buildImportPayload(task, context)
  assert.equal(off.notification, false)
  assert.deepEqual(off.notificationMetadata, {})
})

test('without a date or reminders only the time of day is set', () => {
  const now = new Date(2026, 0, 5, 20, 13)
  const { tasks } = resolveTemplateSetup(car, createTemplateSetup(car))
  const context = { labelIds: [], projectId: 'default', userId: 1, who: {} }
  for (const task of scheduleTasks(tasks, { now })) {
    const payload = buildImportPayload(task, context)
    assert.equal(payload.nextDueDate, null)
    assert.equal(
      payload.frequencyMetadata.time,
      new Date(2026, 0, 5, 18).toISOString(),
    )
  }
})

test('a chosen first due date and time applies to every task', () => {
  const start = new Date(2026, 0, 7, 9, 15) // A Wednesday.
  const { tasks } = resolveTemplateSetup(car, {
    ...createTemplateSetup(car),
    selected: [],
    customTasks: ['every 3 months', 'every wednesday', 'every monday'].map(
      (repeat, id) => ({ id, title: 'Wash', repeat }),
    ),
  })
  assert.deepEqual(
    scheduleTasks(tasks, { start: start.toISOString() }).map(
      ({ dueDate }) => dueDate,
    ),
    [7, 7, 12].map(day => new Date(2026, 0, day, 9, 15).toISOString()),
  )
  // "Any time" keeps the stamp the rest of the app reads as date only.
  const anytime = new Date(2026, 0, 7, 23, 59, 59).toISOString()
  assert.equal(scheduleTasks(tasks, { start: anytime })[0].dueDate, anytime)
})
