import assert from 'node:assert/strict'
import { test } from 'node:test'

import moment from 'moment'

import {
  fromRepeatForm,
  lateExample,
  MONTHS,
  toRepeatForm,
  upcomingDates,
} from '../src/utils/CustomRepeat.js'
import { getRepeatError } from '../src/utils/TaskDraft.js'

const anchor = { time: moment('2027-01-04T09:00').format(), timezone: 'UTC' }
// A Monday, the first one of its month.
const due = moment('2027-01-04T09:00').toISOString()
const roundTrip = repeat => fromRepeatForm(toRepeatForm(repeat, due), anchor)
const days = dates => dates.map(date => date.format('YYYY-MM-DD'))

test('every kind of custom repeat survives being opened', () => {
  const repeats = [
    { frequency: 2, frequencyMetadata: { unit: 'weeks' }, type: 'interval' },
    { frequency: 8, frequencyMetadata: { unit: 'hours' }, type: 'interval' },
    {
      frequency: 1,
      frequencyMetadata: {
        days: ['monday', 'friday'],
        occurrences: [],
        weekPattern: 'every_week',
      },
      type: 'days_of_the_week',
    },
    {
      frequency: 1,
      frequencyMetadata: {
        days: ['tuesday'],
        occurrences: [2, -1],
        weekPattern: 'week_of_month',
      },
      type: 'days_of_the_week',
    },
    {
      frequency: 15,
      frequencyMetadata: { months: ['may', 'october'] },
      type: 'day_of_the_month',
    },
    {
      frequency: 31,
      frequencyMetadata: { months: MONTHS },
      type: 'day_of_the_month',
    },
  ]
  for (const { type, ...rest } of repeats) {
    for (const isRolling of [false, true]) {
      const repeat = {
        ...rest,
        frequencyMetadata: { ...rest.frequencyMetadata, ...anchor },
        frequencyType: type,
        isRolling,
      }
      assert.deepEqual(roundTrip(repeat), repeat)
    }
  }
})

test('typed day names are recognised', () => {
  const form = toRepeatForm(
    {
      frequencyMetadata: { days: ['Monday', 'Friday'] },
      frequencyType: 'days_of_the_week',
    },
    due,
  )
  assert.deepEqual(form.days, ['monday', 'friday'])
})

test('a new custom repeat starts complete, from the due date', () => {
  const form = toRepeatForm({ frequencyType: 'once' }, due)
  assert.deepEqual(form.days, ['monday'])
  assert.deepEqual(form.occurrences, [1])
  for (const change of [
    {},
    { unit: 'months' },
    { monthBy: 'weekday', unit: 'months' },
    { someMonths: true, unit: 'months' },
  ]) {
    const repeat = fromRepeatForm({ ...form, ...change }, anchor)
    assert.equal(getRepeatError(repeat), null)
  }
})

test('picked days only count when they can be kept', () => {
  const form = toRepeatForm({ frequencyType: 'once' }, due)
  const everyTwo = fromRepeatForm({ ...form, every: 2 }, anchor)
  assert.equal(everyTwo.frequencyType, 'interval')
  assert.equal(everyTwo.isRolling, false)
  const afterDone = fromRepeatForm({ ...form, afterDone: true }, anchor)
  assert.equal(afterDone.frequencyType, 'weekly')
  assert.equal(afterDone.isRolling, true)
})

test('upcoming dates follow the server', () => {
  const task = { frequencyType: 'once', nextDueDate: due }
  const form = toRepeatForm(task, due)
  const upcoming = changes =>
    days(upcomingDates(task, fromRepeatForm({ ...form, ...changes }, anchor)))
  assert.deepEqual(upcoming({ every: 2 }), [
    '2027-01-04',
    '2027-01-18',
    '2027-02-01',
  ])
  assert.deepEqual(upcoming({ days: ['wednesday', 'monday'] }), [
    '2027-01-04',
    '2027-01-06',
    '2027-01-11',
  ])
  assert.deepEqual(upcoming({ date: 31, unit: 'months' }), [
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
  ])
  assert.deepEqual(
    upcoming({ date: 4, months: ['may'], someMonths: true, unit: 'months' }),
    ['2027-05-04', '2028-05-04', '2029-05-04'],
  )
})

// Expected dates come from running the server's own scheduler.
test('the late example shows what each choice does', () => {
  const task = { frequencyType: 'once', nextDueDate: due }
  const example = changes => {
    const form = { ...toRepeatForm(task, due), ...changes }
    const { done, missed, next } = lateExample(task, form, anchor)
    return days([missed, done, next])
  }
  const weekly = ['2027-01-11', '2027-01-12']
  assert.deepEqual(example({}), [...weekly, '2027-01-11'])
  assert.deepEqual(example({ skipMissed: true }), [...weekly, '2027-01-18'])
  assert.deepEqual(example({ afterDone: true }), [...weekly, '2027-01-19'])
  // The month it is done in is tried first, so it has to be before the date.
  const monthly = ['2027-02-04', '2027-03-03']
  assert.deepEqual(example({ unit: 'months' }), [...monthly, '2027-02-04'])
  assert.deepEqual(example({ skipMissed: true, unit: 'months' }), [
    ...monthly,
    '2027-03-04',
  ])
})
