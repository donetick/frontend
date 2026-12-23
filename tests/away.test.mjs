import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { URL } from 'node:url'
import vm from 'node:vm'

import { transformSync } from '@swc/core'

import { buildAgenda } from '../src/utils/Agenda.js'
import * as away from '../src/utils/Away.js'
import {
  applyFilter,
  getFilterOverdueCount,
} from '../src/utils/FilterEngine.js'
import {
  activeDueDate,
  countOverdue,
  isOnHold,
  isOverdue,
} from '../src/utils/TaskDates.js'

const {
  applyChoices,
  awayWindow,
  choicesFromPeriod,
  choicesToSave,
  currentAway,
  findAway,
  getAwayPeople,
  groupByOutcome,
  isAwayNow,
  onHoldReturnDate,
  reminderBlocks,
  setChoice,
  shouldRemind,
} = away

const period = (rest = {}) => ({
  choices: [],
  id: 1,
  returnDate: '2027-01-04',
  startDate: '2026-12-24',
  status: 'scheduled',
  timezone: 'Europe/Berlin',
  userId: 1,
  ...rest,
})

// ── On hold and due ──

const hoursFromNow = hours =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

test('a task on hold is never late or due, but keeps its date', () => {
  const held = { nextDueDate: hoursFromNow(-48), onHold: true }
  const late = { nextDueDate: hoursFromNow(-48) }
  assert.equal(isOnHold(held), true)
  assert.equal(isOverdue(held), false)
  assert.equal(activeDueDate(held), null)
  assert.equal(isOverdue(late), true)
  assert.equal(activeDueDate(late), late.nextDueDate)
  assert.equal(activeDueDate({}), null)
  assert.equal(isOverdue({ nextDueDate: null }), false)
  assert.equal(countOverdue([held, late, { ...late, onHold: false }]), 2)
})

test('no due date filter finds a task on hold, though it has a date', () => {
  const held = { id: 1, nextDueDate: hoursFromNow(-1), onHold: true }
  const matches = (operator, value = null) =>
    applyFilter([held], {
      conditions: [{ operator, type: 'dueDate', value }],
    }).length === 1
  for (const operator of [
    'isOverdue',
    'isDueToday',
    'isDueTomorrow',
    'isDueThisWeek',
    'isDueThisMonth',
  ]) {
    assert.equal(matches(operator), false, operator)
  }
  assert.equal(matches('before', 'today'), false)
  assert.equal(matches('anyOf', ['isOverdue', 'isDueToday']), false)
  assert.equal(matches('hasDueDate'), true)
  assert.equal(matches('hasNoDueDate'), false)
  assert.equal(getFilterOverdueCount([held], null), 0)
})

test('the agenda leaves tasks on hold out of every day', () => {
  const now = new Date(2026, 11, 28, 12)
  const task = (id, day, rest) => ({
    assignedTo: 1,
    id,
    nextDueDate: new Date(2026, 11, day, 18).toISOString(),
    ...rest,
  })
  const { days, overdue } = buildAgenda(
    [
      task('late', 26),
      task('held-late', 26, { onHold: true }),
      task('today', 28),
      task('held-today', 28, { onHold: true }),
    ],
    { days: 7, now, userId: 1 },
  )
  assert.deepEqual(
    overdue.map(({ id }) => id),
    ['late'],
  )
  assert.deepEqual(
    days.flatMap(({ chores }) => chores.map(({ id }) => id)),
    ['today'],
  )
})

const compile = (path, modules) => {
  const module = { exports: {} }
  vm.runInNewContext(
    transformSync(readFileSync(new URL(path, import.meta.url), 'utf8'), {
      jsc: { parser: { jsx: true, syntax: 'ecmascript' }, target: 'es2022' },
      module: { type: 'commonjs' },
    }).code,
    {
      console: { error: console.error, log() {} },
      Date,
      exports: module.exports,
      module,
      require: name => modules[name] ?? {},
    },
  )
  return module.exports
}
const { default: moment } = await import('moment')
const { ChoreSorter, ChoresGrouper } = compile('../src/utils/Chores.jsx', {
  './Colors.jsx': { TASK_COLOR: {} },
  './TaskDates.js': { activeDueDate, isOnHold },
  moment: { __esModule: true, default: moment },
})

test('lists group tasks on hold together and sort them last', () => {
  const tasks = [
    { id: 'held', nextDueDate: hoursFromNow(-5), onHold: true, priority: 1 },
    { id: 'late', nextDueDate: hoursFromNow(-5), priority: 4 },
    { id: 'any', nextDueDate: null, priority: 0 },
  ].map(task => ({ status: 0, ...task }))
  assert.equal([...tasks].sort(ChoreSorter).at(-1).id, 'held')
  for (const groupBy of ['default', 'due_date']) {
    const groups = Array.from(ChoresGrouper(groupBy, tasks), group => [
      group.isOnHold ?? false,
      Array.from(group.content, ({ id }) => id),
    ])
    assert.deepEqual(
      groups,
      [
        [false, ['late']],
        [true, ['held']],
        [false, ['any']],
      ],
      groupBy,
    )
  }
  // Nobody away, nothing new on screen.
  const usual = tasks.map(task => ({ ...task, onHold: false }))
  assert.ok(ChoresGrouper('default', usual).every(group => !group.isOnHold))
})

test('widgets get no due date for a task on hold', () => {
  const { buildProjectWidgetTasks, buildWidgetTasks } = compile(
    '../src/service/WidgetService.js',
    {
      '../utils/TaskDates': { activeDueDate },
      '@capacitor/core': { registerPlugin: () => ({}) },
    },
  )
  const held = { id: 1, name: 'Bins', nextDueDate: hoursFromNow(-5) }
  assert.equal(buildWidgetTasks([held]).length, 1)
  assert.equal(buildWidgetTasks([{ ...held, onHold: true }]).length, 0)
  const [task] = buildProjectWidgetTasks([{ ...held, onHold: true }])
  assert.equal(task.dueDate, null)
})

// ── Periods ──

test('a window runs from midnight to midnight in its own timezone', () => {
  const { end, start } = awayWindow(period())
  assert.equal(start.toISOString(), '2026-12-23T23:00:00.000Z')
  assert.equal(end.toISOString(), '2027-01-03T23:00:00.000Z')
  assert.equal(awayWindow(period({ returnDate: null })).end, null)
  // Across a clock change, and on the day of one.
  const spring = awayWindow(
    period({
      returnDate: '2026-03-30',
      startDate: '2026-03-08',
      timezone: 'America/New_York',
    }),
  )
  assert.equal(spring.start.toISOString(), '2026-03-08T05:00:00.000Z')
  assert.equal(spring.end.toISOString(), '2026-03-30T04:00:00.000Z')
})

test('dates settle who is away when the saved copy is old', () => {
  const at = iso => new Date(iso)
  assert.equal(isAwayNow(period(), at('2026-12-23T12:00:00Z')), false)
  assert.equal(isAwayNow(period(), at('2026-12-24T12:00:00Z')), true)
  const active = period({ status: 'active' })
  assert.equal(isAwayNow(active, at('2027-01-03T22:59:00Z')), true)
  assert.equal(isAwayNow(active, at('2027-01-03T23:00:00Z')), false)
  assert.deepEqual(currentAway([active], at('2027-01-05T00:00:00Z')), [])
  assert.equal(findAway([active], 2), null)
  assert.equal(findAway(undefined, 1), null)
})

test('the day a task comes back is the one the person picked', () => {
  // Midnight in Berlin is still January 3 in New York.
  const chore = { onHoldUntil: '2027-01-03T23:00:00Z' }
  assert.equal(onHoldReturnDate(chore, [period()]), '2027-01-04')
  assert.equal(onHoldReturnDate({ onHoldUntil: null }, [period()]), null)
  assert.match(onHoldReturnDate(chore, []), /^2027-01-0[34]$/)
})

test('who can set whose time away', () => {
  const member = (userId, role = 'member', rest = {}) => ({
    isActive: true,
    role,
    userId,
    ...rest,
  })
  const members = [
    member(1, 'admin'),
    member(2),
    member(3),
    member(4, 'manager'),
    member(5, 'member', { isActive: false }),
  ]
  const ids = options =>
    getAwayPeople({ members, ...options }).map(({ userId }) => userId)
  assert.deepEqual(ids({ userId: 3 }), [3])
  assert.deepEqual(ids({ userId: 1 }), [1, 2, 3, 4])
  assert.deepEqual(ids({ userId: 4 }), [4, 1, 2, 3])
  assert.deepEqual(ids({ childIds: [3], userId: 2 }), [2, 3])
})

// ── Review ──

const task = (choreId, rest = {}) => ({
  choreId,
  coverOptions: [2, 3],
  defaultAction: 'wait',
  defaultCoverUserId: null,
  name: `Task ${choreId}`,
  nextDueDate: `2026-12-${20 + choreId}T18:00:00Z`,
  userId: 1,
  ...rest,
})
const covered = (choreId, by, rest) =>
  task(choreId, { defaultAction: 'cover', defaultCoverUserId: by, ...rest })
const pick = (action, coverUserId = null) => ({ action, coverUserId })

test('tasks are grouped by outcome, the busiest cover first', () => {
  const tasks = applyChoices(
    [task(5), covered(1, 3), covered(4, 2), covered(2, 2), task(3)],
    setChoice({}, task(3), pick('keep')),
  )
  assert.deepEqual(
    groupByOutcome(tasks).map(group => [
      group.key,
      group.tasks.map(({ choreId }) => choreId),
    ]),
    [
      ['cover:2', [2, 4]],
      ['cover:3', [1]],
      ['wait', [5]],
      ['keep', [3]],
    ],
  )
  assert.deepEqual(groupByOutcome([]), [])
})

test('only what differs from the default is kept and saved', () => {
  const tasks = [covered(1, 2), task(2)]
  let choices = setChoice({}, tasks[0], pick('cover', 3))
  choices = setChoice(choices, tasks[1], pick('keep'))
  assert.deepEqual(choicesToSave(tasks, choices), [
    { action: 'cover', choreId: 1, coverUserId: 3, userId: 1 },
    { action: 'keep', choreId: 2, userId: 1 },
  ])
  choices = setChoice(choices, tasks[0], pick('cover', 2))
  choices = setChoice(choices, tasks[1], pick('wait'))
  assert.deepEqual(choices, {})
  assert.deepEqual(choicesToSave(tasks, choices), [])
})

test('the same task can be decided separately for two people', () => {
  const tasks = [task(1), task(1, { userId: 2 })]
  const choices = setChoice({}, tasks[1], pick('keep'))
  assert.deepEqual(
    applyChoices(tasks, choices).map(({ action }) => action),
    ['wait', 'keep'],
  )
})

test('editing starts from saved choices and drops ones no longer possible', () => {
  const saved = period({
    choices: [
      { action: 'cover', choreId: 1, coverUserId: 9, userId: 1 },
      { action: 'keep', choreId: 2, userId: 1 },
      { action: 'wait', choreId: 8, userId: 1 },
    ],
  })
  const choices = choicesFromPeriod(saved)
  const tasks = [task(1), task(2), covered(3, 2)]
  assert.deepEqual(
    applyChoices(tasks, choices).map(({ action }) => action),
    ['wait', 'keep', 'cover'],
  )
  // Person 9 can't cover any more. Task 8 isn't on the list, so nobody
  // changed their mind about it.
  assert.deepEqual(choicesToSave(tasks, choices, saved), [
    { action: 'keep', choreId: 2, userId: 1 },
    { action: 'wait', choreId: 8, userId: 1 },
  ])
  // In a new period, a task that dropped off the list has nothing saved yet.
  assert.deepEqual(choicesToSave([task(1)], choices), [])
})

// ── Reminders on this device ──

const reminds = (chore, at, periods, userId = 1) =>
  shouldRemind(
    { id: 10, ...chore },
    new Date(at),
    reminderBlocks(periods, userId),
  )

test('nobody is reminded of a task on hold', () => {
  const chore = { nextDueDate: '2026-12-10T18:00:00Z' }
  assert.equal(reminds(chore, '2026-12-10T17:00:00Z', []), true)
  assert.equal(
    reminds({ ...chore, onHold: true }, '2026-12-10T17:00:00Z', []),
    false,
  )
})

test('planned time away already stops the reminders inside it', () => {
  const periods = [period()]
  const due = nextDueDate => ({ nextDueDate })
  // Due before leaving, reminded before leaving.
  assert.equal(
    reminds(due('2026-12-23T18:00:00Z'), '2026-12-23T17:00:00Z', periods),
    true,
  )
  // Due while away, even if the reminder would come before.
  assert.equal(
    reminds(due('2026-12-26T18:00:00Z'), '2026-12-23T18:00:00Z', periods),
    false,
  )
  // Due earlier, followed up while away.
  assert.equal(
    reminds(due('2026-12-23T18:00:00Z'), '2026-12-25T18:00:00Z', periods),
    false,
  )
  // Due after coming back: only the reminders after that arrive.
  const after = due('2027-01-05T18:00:00Z')
  assert.equal(reminds(after, '2027-01-02T18:00:00Z', periods), false)
  assert.equal(reminds(after, '2027-01-04T18:00:00Z', periods), true)
  // Someone else's time away changes nothing here.
  assert.equal(
    reminds(due('2026-12-26T18:00:00Z'), '2026-12-26T17:00:00Z', periods, 2),
    true,
  )
})

test('open-ended time away has no end, and kept tasks still remind', () => {
  const periods = [
    period({
      choices: [
        { action: 'keep', choreId: 10, userId: 1 },
        { action: 'wait', choreId: 11, userId: 1 },
      ],
      returnDate: null,
    }),
  ]
  const chore = { nextDueDate: '2027-06-01T18:00:00Z' }
  assert.equal(reminds(chore, '2027-06-01T17:00:00Z', periods), true)
  assert.equal(
    reminds({ ...chore, id: 11 }, '2027-06-01T17:00:00Z', periods),
    false,
  )
})

test('the scheduler plans only what is still wanted', async () => {
  const scheduled = []
  const { scheduleChoreNotification } = compile(
    '../src/views/Chores/LocalNotificationScheduler.js',
    {
      '../../utils/Away': away,
      '@capacitor/core': {},
      '@capacitor/local-notifications': {
        LocalNotifications: {
          getPending: async () => ({ notifications: [] }),
          schedule: async ({ notifications }) =>
            scheduled.push(...notifications),
        },
      },
      '@capacitor/preferences': {},
      murmurhash: { __esModule: true, default: { v3: text => text.length } },
    },
  )
  const day = offset => {
    const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000)
    return date.toISOString()
  }
  const chore = (id, dueIn, rest) => ({
    assignedTo: 1,
    id,
    name: id,
    nextDueDate: day(dueIn),
    notification: true,
    notificationMetadata: { templates: [{ unit: 'm', value: 0 }] },
    ...rest,
  })
  const chores = [
    chore('before', 1),
    chore('during', 6),
    chore('kept', 6),
    chore('anyone', 6, { assignedTo: null, assignees: [] }),
    chore('held', 1, { onHold: true }),
    chore('after', 20),
  ]
  const periods = [
    period({
      choices: [{ action: 'keep', choreId: 'kept', userId: 1 }],
      returnDate: day(12).slice(0, 10),
      startDate: day(3).slice(0, 10),
      timezone: 'UTC',
    }),
  ]
  const plan = async awayPeriods => {
    scheduled.length = 0
    await scheduleChoreNotification(chores, { id: 1 }, null, {}, awayPeriods)
    return scheduled.map(({ title }) => title)
  }
  assert.deepEqual(await plan(periods), ['before', 'kept', 'after'])
  // An older server, or nobody away.
  assert.deepEqual(await plan(null), [
    'before',
    'during',
    'kept',
    'anyone',
    'after',
  ])
})
