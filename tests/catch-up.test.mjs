import assert from 'node:assert/strict'
import test from 'node:test'

import { buildAgenda } from '../src/utils/Agenda.js'
import {
  canPlan,
  dayOf,
  planDays,
  planTimestamp,
  quickDays,
  spreadTasks,
} from '../src/utils/CatchUp.js'
import { applyFilter } from '../src/utils/FilterEngine.js'
import { activeDueDate, isOverdue } from '../src/utils/TaskDates.js'

const now = new Date(2027, 2, 13, 12)
const nextDueDate = planTimestamp('2027-03-08')
const plannedFor = planTimestamp('2027-03-14')
const task = Object.freeze({
  id: 1,
  assignedTo: 1,
  status: 0,
  nextDueDate,
  plannedFor,
})

test('the plan moves attention once without changing the recurrence anchor', () => {
  assert.equal(isOverdue(task, now), false)
  const agenda = buildAgenda([task], { days: 3, now, userId: 1 })
  assert.deepEqual(agenda.overdue, [])
  assert.deepEqual(
    agenda.days.map(day => day.offset),
    [1],
  )
  assert.equal(agenda.days[0].chores[0].nextDueDate, nextDueDate)
  assert.equal(isOverdue(task, new Date(2027, 2, 15)), true)
  assert.equal(isOverdue({ ...task, plannedFor: null }, now), true)
  assert.equal(activeDueDate({ ...task, onHold: true }), null)
})

test('due filters see the planned day and exclude it from the overdue list', () => {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  const planned = {
    ...task,
    nextDueDate: new Date(0).toISOString(),
    plannedFor: planTimestamp(dayOf(date)),
  }
  const filter = operator =>
    applyFilter(
      [planned],
      {
        conditions: [{ type: 'dueDate', operator, value: null }],
        operator: 'AND',
      },
      { userId: 1 },
    )
  assert.deepEqual(filter('isDueTomorrow'), [planned])
  assert.deepEqual(filter('isOverdue'), [])
})

test('balance by existing load and earlier day, including plans already made', () => {
  const tasks = [2, 3, 4, 5].map(id => ({ ...task, id, plannedFor: null }))
  const workload = [
    task,
    { ...task, id: 6, onHold: true },
    { ...task, id: 7, status: 3 },
  ]
  assert.deepEqual(spreadTasks(tasks, workload, 3, now), {
    2: '2027-03-15',
    3: '2027-03-16',
    4: '2027-03-14',
    5: '2027-03-15',
  })
  assert.equal(dayOf(plannedFor), '2027-03-14')
  const end = new Date(plannedFor)
  assert.deepEqual(
    [end.getHours(), end.getMinutes(), end.getSeconds()],
    [23, 59, 59],
  )
})

test('exclude unscheduled, deadline-bound, inactive, pending and unsupported tasks', () => {
  assert.equal(canPlan({ ...task, plannedFor: null }), true)
  for (const fields of [
    { nextDueDate: null },
    { deadlineOffset: 3600 },
    { isActive: false },
    { onHold: true },
    { status: 3 },
    { _pendingCreate: true },
    { plannedFor: undefined },
  ]) {
    assert.equal(canPlan({ ...task, ...fields }), false)
  }
})

test('weekend includes the remaining weekend days across daylight saving', () => {
  const weekend = ['2027-03-13', '2027-03-14']
  assert.deepEqual(planDays('weekend', '2027-03-12'), weekend)
  assert.deepEqual(planDays('weekend', now), weekend)
  assert.deepEqual(planDays('weekend', '2027-03-14'), ['2027-03-14'])
  assert.deepEqual(
    spreadTasks([{ id: 2 }, { id: 3 }, { id: 4 }], [task], 'weekend', now),
    {
      2: '2027-03-13',
      3: '2027-03-13',
      4: '2027-03-14',
    },
  )
})

test('next week runs from the following Monday through Sunday across years', () => {
  const week = planDays('next-week', '2026-12-28')
  assert.equal(week.length, 7)
  assert.equal(week[0], '2027-01-04')
  assert.equal(week[6], '2027-01-10')
  assert.deepEqual(planDays('next-week', '2027-01-03'), week)
  assert.equal(quickDays('2027-01-03').nextWeek, week[0])
})

test('single day shortcuts clamp next month to the last available date', () => {
  assert.deepEqual(quickDays('2027-01-31'), {
    today: '2027-01-31',
    tomorrow: '2027-02-01',
    nextWeek: '2027-02-01',
    nextMonth: '2027-02-28',
  })
  assert.equal(quickDays('2028-01-31').nextMonth, '2028-02-29')
})
