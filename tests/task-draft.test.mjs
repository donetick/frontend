import assert from 'node:assert/strict'
import { test } from 'node:test'

import moment from 'moment'

import {
  applyTaskRules,
  changedFields,
  dueDateFields,
  firstMatchingDay,
  getRepeatError,
  repeatFields,
  rescheduleFields,
  toTaskRequest,
} from '../src/utils/TaskDraft.js'

const base = {
  assignedTo: 1,
  assignees: [{ userId: 1 }],
  assignStrategy: 'keep_last_assigned',
  frequency: 1,
  frequencyType: 'once',
  id: 7,
  name: 'Bins',
  nextDueDate: null,
}

test('renaming a Thing-triggered task keeps its trigger', () => {
  const request = toTaskRequest({
    ...base,
    frequencyType: 'trigger',
    name: 'Renamed',
    thingChore: { condition: 'gt', thingId: 3, triggerState: '0' },
    updatedAt: '2020-01-01T00:00:00Z',
  })
  assert.deepEqual(request.thingTrigger, {
    condition: 'gt',
    thingID: 3,
    triggerState: '0',
  })
  assert.equal('updatedAt' in request, false)
})

test('a task that stops repeating drops what only repeats have', () => {
  const task = applyTaskRules({
    ...base,
    assignees: [{ userId: 1 }, { userId: 2 }],
    assignmentRotation: { mode: 'completions', count: 2 },
    assignStrategy: 'round_robin',
    isRolling: true,
  })
  assert.equal(task.assignStrategy, 'keep_last_assigned')
  assert.equal(task.assignmentRotation, null)
  assert.equal(task.isRolling, false)
  assert.equal(task.assignees.length, 2)
})

test('nobody picked means anyone, and an outsider never holds the task', () => {
  assert.deepEqual(
    (({ assignStrategy, assignedTo }) => ({ assignedTo, assignStrategy }))(
      applyTaskRules({ ...base, assignees: [] }),
    ),
    { assignedTo: null, assignStrategy: 'no_assignee' },
  )
  assert.equal(applyTaskRules({ ...base, assignedTo: 9 }).assignedTo, 1)
})

test('free accounts cannot carry Plus reminders through a save', () => {
  const task = {
    ...base,
    nextDueDate: '2026-12-20T10:00:00Z',
    notificationMetadata: {
      templates: [
        { unit: 'h', value: -1 },
        { unit: 'm', value: 0 },
      ],
    },
  }
  assert.equal(toTaskRequest(task).notificationMetadata.templates.length, 1)
  assert.equal(
    toTaskRequest(task, { isPlus: true }).notificationMetadata.templates.length,
    2,
  )
  const always = toTaskRequest({ ...task, frequencyType: 'always' })
  assert.equal(always.notification, false)
  assert.equal(always.nextDueDate, null)
})

test('starting to repeat gives an undated task a first date', () => {
  const daily = repeatFields(base, { frequency: 1, frequencyType: 'daily' })
  assert.equal(
    moment(daily.nextDueDate).format('YYYY-MM-DD HH:mm:ss'),
    `${moment().format('YYYY-MM-DD')} 23:59:59`,
  )
  const weekly = repeatFields(base, {
    frequency: 1,
    frequencyMetadata: {
      days: ['tuesday'],
      time: moment('2026-01-01T08:30').format(),
    },
    frequencyType: 'days_of_the_week',
  })
  assert.equal(moment(weekly.nextDueDate).day(), 2)
  assert.equal(moment(weekly.nextDueDate).format('HH:mm'), '08:30')
  assert.equal(
    moment(weekly.frequencyMetadata.time).toISOString(),
    weekly.nextDueDate,
  )
})

test('an existing date survives a change of repeat', () => {
  const nextDueDate = new Date('2026-12-25T09:00:00Z').toISOString()
  const task = { ...base, nextDueDate }
  assert.equal(
    repeatFields(task, { frequencyType: 'weekly' }).nextDueDate,
    nextDueDate,
  )
  assert.equal(
    repeatFields(task, { frequencyType: 'always' }).nextDueDate,
    null,
  )
})

test('moving the date of a custom repeat moves its time of day too', () => {
  const date = moment('2026-12-25T07:15').toDate()
  const custom = { ...base, frequencyType: 'interval' }
  assert.ok(
    moment(dueDateFields(custom, date).frequencyMetadata.time).isSame(date),
  )
  assert.equal('frequencyMetadata' in dueDateFields(base, date), false)
})

test('monthly patterns land on the right day', () => {
  const lastFriday = firstMatchingDay(
    {
      frequencyMetadata: {
        days: ['friday'],
        occurrences: [-1],
        weekPattern: 'week_of_month',
      },
      frequencyType: 'days_of_the_week',
    },
    moment('2026-12-01'),
  )
  assert.equal(lastFriday.format('YYYY-MM-DD'), '2026-12-25')
  const thirtyFirst = firstMatchingDay(
    {
      frequency: 31,
      frequencyMetadata: { months: ['february'] },
      frequencyType: 'day_of_the_month',
    },
    moment('2026-12-01'),
  )
  assert.equal(thirtyFirst.format('YYYY-MM-DD'), '2027-02-28')
})

test('incomplete custom repeats are named', () => {
  assert.ok(getRepeatError({ frequencyType: 'days_of_the_week' }))
  assert.ok(getRepeatError({ frequencyType: 'day_of_the_month' }))
  assert.equal(getRepeatError({ frequencyType: 'daily' }), null)
})

test('undo covers everything that changed', () => {
  const after = { ...base, name: 'New', priority: 2 }
  assert.deepEqual(changedFields(base, after), { name: 'Bins', priority: null })
})

test('repeats keep the timezone, so daylight saving does not move them', () => {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  const daily = repeatFields(base, { frequency: 1, frequencyType: 'daily' })
  assert.deepEqual(daily.frequencyMetadata, { timezone: timeZone })
  const moved = dueDateFields({ ...base, ...daily }, new Date())
  assert.deepEqual(moved.frequencyMetadata, { timezone: timeZone })
})

test('a time set after "every weekday" is the time it repeats at', () => {
  const weekdays = repeatFields(base, {
    frequency: 1,
    frequencyMetadata: {
      days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
    },
    frequencyType: 'days_of_the_week',
  })
  const date = moment('2026-12-22T09:00').toDate()
  const task = { ...base, ...weekdays }
  const request = toTaskRequest({ ...task, ...dueDateFields(task, date) })
  assert.equal(
    moment(request.frequencyMetadata.time).toISOString(),
    request.nextDueDate,
  )
  assert.equal(request.frequencyMetadata.days.length, 5)
})

test('rescheduling moves one occurrence, not the time it repeats at', () => {
  const time = moment('2026-12-21T09:00').format()
  const task = {
    ...base,
    frequencyMetadata: { days: ['monday', 'tuesday'], time },
    frequencyType: 'days_of_the_week',
    nextDueDate: moment(time).toISOString(),
  }
  const tonight = moment('2026-12-21T20:00').toDate()
  const moved = { ...task, ...rescheduleFields(task, tonight) }
  assert.equal(moved.nextDueDate, tonight.toISOString())
  assert.equal(moved.frequencyMetadata.time, time)
  // Nor does changing its days afterwards.
  const edited = repeatFields(moved, {
    ...task,
    frequencyMetadata: { days: ['monday'] },
  })
  assert.equal(moment(edited.frequencyMetadata.time).format('HH:mm'), '09:00')
})
