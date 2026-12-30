import assert from 'node:assert/strict'
import { test } from 'node:test'

import { taskTemplates, visibleTaskIndexes } from '../src/data/taskTemplates.js'
import { buildImportPayload } from '../src/utils/taskImport/buildImportPayload.js'
import { templateAssignments } from '../src/utils/taskImport/templateAssignment.js'
import { changeSeason } from '../src/utils/taskImport/templateSeason.js'
import {
  createTemplateSetup,
  hasNameConflict,
  prepareTemplateSetup,
  resolveTemplateSetup,
  scheduleTasks,
  templateRows,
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

test('every optional combination can be imported together with local dates', () => {
  const now = new Date(2026, 2, 7, 23, 30)
  for (const template of taskTemplates) {
    const enabled = (template.capabilities ?? []).map(group => group.id)
    const season = template.seasonal ? { start: '04-01', end: '10-31' } : null
    const selected = visibleTaskIndexes(template, enabled, season)
    const setup = {
      ...createTemplateSetup(template),
      enabled,
      selected,
      season,
    }
    const { errors, tasks } = prepareTemplateSetup(template, setup, { now })
    assert.deepEqual(errors, [], template.id)
    assert.equal(tasks.length, template.document.tasks.length, template.id)
    assert.equal(
      new Set(tasks.map(t => t.title)).size,
      tasks.length,
      template.id,
    )
    for (const id of enabled)
      assert.ok(
        template.document.tasks.some(task => task.capability === id),
        id,
      )
    for (const task of tasks) {
      const due = new Date(task.dueDate)
      assert.ok(due > now, task.title)
      assert.match(task.time, /^([01]\d|2[0-3]):[0-5]\d$/)
      assert.equal(due.getHours(), Number(task.time.slice(0, 2)), task.title)
      assert.equal(due.getMinutes(), Number(task.time.slice(-2)), task.title)
    }
  }
})

test('school nights follow the chosen days, including Sunday night for Monday', () => {
  const school = taskTemplates.find(t => t.id === 'school-days')
  const setup = {
    ...createTemplateSetup(school),
    days: ['monday', 'wednesday'],
    names: ['A', 'B'],
    times: { 'task-1': '07:15' },
  }
  const { tasks } = prepareTemplateSetup(school, setup, {
    now: new Date(2026, 0, 4, 13),
  })
  const copySize = setup.selected.length
  for (const index of [0, copySize]) {
    assert.deepEqual(tasks[index].repeat.frequencyMetadata.days, [
      'Tuesday',
      'Sunday',
    ])
    assert.equal(
      tasks[index].dueDate,
      new Date(2026, 0, 4, 19, 30).toISOString(),
    )
    assert.equal(
      tasks[index + 1].dueDate,
      new Date(2026, 0, 5, 7, 15).toISOString(),
    )
    assert.equal(
      tasks[index + 2].dueDate,
      new Date(2026, 0, 5, 16).toISOString(),
    )
  }
})

test('a task can keep its own repeat when shared days change', () => {
  const laundry = taskTemplates.find(t => t.id === 'laundry')
  const setup = {
    ...createTemplateSetup(laundry),
    days: ['saturday'],
    repeats: { 2: 'every sunday' },
  }
  const rows = templateRows(laundry, setup)
  assert.deepEqual(
    rows.map(row => row.task.repeat),
    ['every saturday', 'every saturday', 'every sunday'],
  )
  assert.deepEqual(
    rows.map(row => row.time),
    ['08:00', '09:30', '19:00'],
  )
})

test('a daily routine starts today only if its time is still ahead', () => {
  const morning = taskTemplates.find(t => t.id === 'morning-routine')
  const setup = createTemplateSetup(morning)
  const due = hour =>
    prepareTemplateSetup(morning, setup, { now: new Date(2026, 0, 5, hour) })
      .tasks[0].dueDate
  assert.equal(due(7), new Date(2026, 0, 5, 7, 30).toISOString())
  assert.equal(due(8), new Date(2026, 0, 6, 7, 30).toISOString())
})

test('a custom start supports individual time edits and reminders restore undated tasks', () => {
  const bedtime = taskTemplates.find(t => t.id === 'bedtime-routine')
  const now = new Date(2026, 0, 5, 12)
  const setup = {
    ...createTemplateSetup(bedtime),
    start: new Date(2026, 0, 8, 22).toISOString(),
    times: { 'task-0': '20:15' },
  }
  const { tasks } = prepareTemplateSetup(bedtime, setup, { now })
  assert.equal(tasks[0].dueDate, new Date(2026, 0, 8, 20, 15).toISOString())
  assert.equal(tasks[1].dueDate, setup.start)
  const undated = { ...setup, start: null, withDueDates: false }
  assert.equal(
    prepareTemplateSetup(bedtime, undated, { now }).tasks[0].dueDate,
    null,
  )
  assert.equal(
    prepareTemplateSetup(bedtime, undated, {
      now,
      reminders: [{ value: 0, unit: 'd' }],
    }).tasks[0].dueDate,
    new Date(2026, 0, 5, 20, 15).toISOString(),
  )
})

const seasonalSetup = (id, season) => {
  const template = taskTemplates.find(item => item.id === id)
  const defaults = createTemplateSetup(template)
  return {
    template,
    setup: { ...defaults, ...changeSeason(template, defaults, season) },
  }
}

test('switching back to all year removes only seasonal jobs and preserves exclusions', () => {
  const season = { start: '04-01', end: '09-30' }
  const { setup, template } = seasonalSetup('pool-care', season)
  assert.deepEqual(
    templateRows(template, setup).map(row => row.timing),
    ['start', 'during', 'during', 'during', 'during', 'end'],
  )
  setup.selected = setup.selected.filter(index => index !== 0 && index !== 2)
  const year = { ...setup, ...changeSeason(template, setup, null) }
  assert.equal(templateRows(template, year).length, 4)
  assert.deepEqual(year.selected, [1, 3, 4])
  assert.equal(year.savedSeason, season)
  const restored = changeSeason(template, year, year.savedSeason)
  assert.deepEqual(restored.selected, setup.selected)
})

test('winter jobs cross January and yearly bookends keep local times', () => {
  const { setup, template } = seasonalSetup('winter-upkeep', {
    start: '11-01',
    end: '03-31',
  })
  setup.withDueDates = false
  setup.times = { 'task-0': '08:15', 'task-4': '17:30' }
  const { errors, tasks } = prepareTemplateSetup(template, setup, {
    now: new Date(2026, 9, 3),
  })
  assert.deepEqual(errors, [])
  assert.equal(tasks[0].dueDate, new Date(2026, 10, 1, 8, 15).toISOString())
  assert.equal(tasks[1].dueDate, new Date(2026, 10, 1, 19).toISOString())
  assert.equal(tasks[4].dueDate, new Date(2027, 2, 31, 17, 30).toISOString())
  assert.deepEqual(tasks[4].repeat, {
    frequencyType: 'day_of_the_month',
    frequency: 31,
    frequencyMetadata: { months: ['march'] },
  })
  const midwinter = prepareTemplateSetup(template, setup, {
    now: new Date(2027, 0, 1),
  })
  assert.equal(
    midwinter.tasks[0].dueDate,
    new Date(2027, 10, 1, 8, 15).toISOString(),
  )
  assert.equal(
    midwinter.tasks[1].dueDate,
    new Date(2027, 0, 1, 19).toISOString(),
  )
})

test('school preparation starts the evening before term and stops before the last school night', () => {
  const season = { start: '09-01', end: '06-18' }
  const { setup, template } = seasonalSetup('school-days', season)
  const { tasks } = prepareTemplateSetup(template, setup, {
    now: new Date(2026, 7, 7),
  })
  assert.equal(tasks[0].dueDate, new Date(2026, 7, 31, 19, 30).toISOString())
  assert.equal(tasks[1].dueDate, new Date(2026, 8, 1, 7, 30).toISOString())
  assert.deepEqual(
    tasks[0].repeat.frequencyMetadata.scheduleBounds.activePeriod,
    { type: 'seasonal', start: '08-31', end: '06-17' },
  )
  assert.deepEqual(
    tasks[1].repeat.frequencyMetadata.scheduleBounds.activePeriod,
    { type: 'seasonal', ...season },
  )
})

test('a short season anchors longer intervals, allows exceptions and respects a chosen start', () => {
  const { setup, template } = seasonalSetup('lawn-care', {
    start: '05-01',
    end: '05-31',
  })
  setup.start = new Date(2026, 3, 12, 9, 30).toISOString()
  setup.timings = { 'task-0': 'always', 'task-1': 'end' }
  setup.customTasks = [
    { id: 'custom', title: 'Test sprinklers', repeat: 'every 6 months' },
  ]
  const { errors, tasks } = prepareTemplateSetup(template, setup)
  assert.deepEqual(errors, [])
  assert.equal(tasks[0].repeat.frequencyMetadata.scheduleBounds, undefined)
  assert.equal(tasks[0].dueDate, new Date(2026, 3, 18, 9, 30).toISOString())
  assert.equal(tasks[1].dueDate, new Date(2026, 4, 31, 9, 30).toISOString())
  assert.equal(tasks.at(-1).dueDate, new Date(2026, 4, 1, 9, 30).toISOString())
  assert.equal(tasks.at(-1).repeat.frequency, 6)
})

test('splitting the first round uses selected rows and follows the chosen order for every copy', () => {
  const template = taskTemplates.find(t => t.id === 'lawn-care')
  const setup = {
    ...createTemplateSetup(template),
    names: ['Front', 'Back'],
    selected: [0, 2, 3],
    customTasks: [{ id: 'x', title: 'Trim hedges', repeat: 'every month' }],
  }
  const rows = templateRows(template, setup)
  const target = {
    assignees: [1, 2, 3].map(userId => ({ userId })),
    assignedTo: 2,
    assignStrategy: 'round_robin',
    assignmentRotation: {
      mode: 'week',
      weekday: 'sunday',
      order: [3, 2, 9, 1],
    },
  }
  const assignments = templateAssignments(rows, target, setup.spread)
  const payloads = prepareTemplateSetup(template, setup).tasks.map(task =>
    buildImportPayload(task, {
      userId: 1,
      labelIds: [],
      who: row => assignments.get(row.rowId),
    }),
  )
  assert.deepEqual(
    payloads.map(payload => payload.assignedTo),
    [2, 1, 3, 2, 2, 1, 3, 2],
  )
  for (const payload of payloads)
    assert.deepEqual(payload.assignmentRotation, {
      mode: 'week',
      weekday: 'sunday',
      order: [2, 1, 3],
    })
  assert.ok(
    [...templateAssignments(rows, target, false).values()].every(
      who => who.assignedTo === 2,
    ),
  )
  const solo = {
    assignedTo: 1,
    assignees: [{ userId: 1 }],
    assignStrategy: 'keep_last_assigned',
    assignmentRotation: null,
  }
  for (const who of templateAssignments(rows, solo, true).values())
    assert.deepEqual(who, solo)
})

test('the evening before a March term exists in non-leap years', () => {
  const { setup, template } = seasonalSetup('school-days', {
    start: '03-01',
    end: '06-15',
  })
  const { tasks } = prepareTemplateSetup(template, setup, {
    now: new Date(2027, 0, 5),
  })
  assert.equal(tasks[0].dueDate, new Date(2027, 1, 28, 19, 30).toISOString())
  assert.equal(tasks[1].dueDate, new Date(2027, 2, 1, 7, 30).toISOString())
})
