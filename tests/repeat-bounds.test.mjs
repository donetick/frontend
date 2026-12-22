import assert from 'node:assert/strict'
import { test } from 'node:test'

import moment from 'moment'

import {
  boundedDates,
  boundsFields,
  boundsOf,
  getBoundsError,
  hasEnded,
  isInSeason,
  isLastOne,
  keepRepeatingFields,
  timesLeft,
} from '../src/utils/RepeatBounds.js'
import {
  applyTaskRules,
  copyTask,
  repeatFields,
} from '../src/utils/TaskDraft.js'

// A Monday.
const due = moment('2027-01-04T09:00').toISOString()
const weekly = {
  assignees: [],
  frequency: 1,
  frequencyMetadata: {},
  frequencyType: 'weekly',
  nextDueDate: due,
}
const summer = { end: '09-30', start: '05-01' }
const none = { season: null, stop: null }
const with_ = (task, bounds) => ({
  ...task,
  ...boundsFields(task, { ...none, ...bounds }),
})
const day = date => moment(date).format('YYYY-MM-DD')
const shown = (task, bounds, count) => {
  const { dates, last } = boundedDates(
    task,
    task.nextDueDate,
    { ...none, ...bounds },
    count,
  )
  return [dates.map(day), last && day(last)]
}

test('limits are stored the way the server reads them', () => {
  const task = with_(weekly, { season: summer, stop: { limit: 12 } })
  assert.deepEqual(task.frequencyMetadata.scheduleBounds, {
    activePeriod: { end: '09-30', start: '05-01', type: 'seasonal' },
    stopRepeating: { completionLimit: 12, type: 'completions' },
  })
  assert.ok(task.frequencyMetadata.timezone)
  assert.deepEqual(boundsOf(task), { season: summer, stop: { limit: 12 } })
  assert.equal('scheduleBounds' in with_(task, none).frequencyMetadata, false)
})

test('the last date follows from the end', () => {
  const first = ['2027-01-04', '2027-01-11', '2027-01-18']
  assert.deepEqual(shown(weekly, { times: 12 }), [first, '2027-03-22'])
  assert.deepEqual(shown(weekly, { stop: { date: '2027-03-31' } }), [
    first,
    '2027-03-29',
  ])
  // The last day itself still counts.
  assert.equal(shown(weekly, { stop: { date: '2027-03-29' } })[1], '2027-03-29')
  assert.deepEqual(shown(weekly, { times: 1 }), [['2027-01-04'], '2027-01-04'])
  assert.deepEqual(shown(weekly, {}), [first, null])
})

test('later dates are unknown when they wait for it to be done', () => {
  const rolling = { ...weekly, isRolling: true }
  assert.deepEqual(shown(rolling, { times: 12 }), [['2027-01-04'], null])
})

test('a season keeps the rhythm of the repeat', () => {
  const biweekly = {
    ...weekly,
    frequency: 2,
    frequencyMetadata: { unit: 'weeks' },
    frequencyType: 'interval',
  }
  assert.deepEqual(shown(biweekly, { season: summer }), [
    ['2027-05-10', '2027-05-24', '2027-06-07'],
    null,
  ])
  const task = with_(weekly, { season: summer })
  assert.equal(
    moment(task.nextDueDate).format(),
    moment('2027-05-03T09:00').format(),
  )
})

test('picked days keep their time of day', () => {
  const task = {
    ...weekly,
    frequencyMetadata: { days: ['monday', 'thursday'] },
    frequencyType: 'days_of_the_week',
  }
  const next = moment(with_(task, { season: summer }).nextDueDate)
  assert.equal(next.format('YYYY-MM-DD HH:mm'), '2027-05-03 09:00')
})

test('a season can span New Year', () => {
  const winter = { end: '02-28', start: '11-01' }
  assert.equal(isInSeason('2027-01-04', winter), true)
  assert.equal(isInSeason('2027-11-01', winter), true)
  assert.equal(isInSeason('2027-06-01', winter), false)
})

test('limits that leave nothing to do are refused', () => {
  const error = (task, bounds) => getBoundsError(task, { ...none, ...bounds })
  assert.equal(error(weekly, { times: 0 }), 'errTimes')
  assert.equal(error(weekly, { stop: { date: '' } }), 'errDate')
  assert.equal(error(weekly, { stop: { date: '2027-01-03' } }), 'errEndsBefore')
  assert.equal(error(weekly, { stop: { date: '2027-01-04' } }), null)
  assert.equal(
    error(weekly, { season: summer, stop: { date: '2027-04-01' } }),
    'errEndsBefore',
  )
  const yearly = { ...weekly, frequencyType: 'yearly' }
  assert.equal(error(yearly, { season: summer }), 'errSeason')
})

test('changing the pattern keeps the limits', () => {
  const task = with_(weekly, { season: summer, stop: { limit: 12 } })
  const change = type => ({
    ...task,
    ...repeatFields(task, { frequency: 1, frequencyType: type }),
  })
  assert.deepEqual(boundsOf(change('daily')), boundsOf(task))
  // Habits have no time of year, and a one-off has no limits at all.
  assert.deepEqual(boundsOf(change('adaptive')), {
    season: null,
    stop: { limit: 12 },
  })
  assert.equal(change('once').frequencyMetadata.scheduleBounds, undefined)
  // Once a year in January is never in summer.
  const january = with_(weekly, { stop: { limit: 3 } })
  january.frequencyMetadata.scheduleBounds.activePeriod = {
    ...summer,
    type: 'seasonal',
  }
  const yearly = repeatFields(january, {
    frequency: 1,
    frequencyType: 'yearly',
  })
  assert.deepEqual(boundsOf({ ...january, ...yearly }), {
    season: null,
    stop: { limit: 3 },
  })
})

test('a new task starts in season, a moved date stays where it was put', () => {
  const task = {
    ...with_(weekly, { season: summer }),
    nextDueDate: due,
  }
  assert.equal(day(applyTaskRules(task).nextDueDate), '2027-05-03')
  assert.equal(
    day(applyTaskRules({ ...task, id: 5 }).nextDueDate),
    '2027-01-04',
  )
})

test('putting off the last one does not end the task', () => {
  const task = applyTaskRules({
    ...with_(weekly, { stop: { date: '2027-01-08' } }),
    id: 5,
    nextDueDate: moment('2027-01-12T09:00').toISOString(),
  })
  assert.deepEqual(boundsOf(task).stop, { date: '2027-01-12' })
})

test('the last one is known from the count or the date', () => {
  const counted = { ...with_(weekly, { stop: { limit: 12 } }), id: 5 }
  assert.equal(timesLeft({ ...counted, completedCount: 4 }), 8)
  assert.equal(isLastOne({ ...counted, completedCount: 10 }), false)
  assert.equal(isLastOne({ ...counted, completedCount: 11 }), true)
  assert.equal(isLastOne(with_(weekly, { stop: { date: '2027-01-10' } })), true)
  assert.equal(
    isLastOne(with_(weekly, { stop: { date: '2027-01-11' } })),
    false,
  )
})

test('an ended task goes on from where it stopped', () => {
  const ended = {
    ...with_(weekly, { stop: { limit: 2 } }),
    id: 5,
    isActive: false,
    nextDueDate: null,
  }
  assert.equal(hasEnded(ended), true)
  assert.equal(hasEnded({ ...ended, nextDueDate: due }), false)
  assert.equal(hasEnded({ ...ended, frequencyMetadata: {} }), false)

  const last = { dueDate: due, performedAt: moment('2027-01-06').toISOString() }
  const next = keepRepeatingFields(ended, last, moment('2027-01-20T12:00'))
  assert.equal(next.isActive, true)
  assert.equal(
    moment(next.nextDueDate).format('YYYY-MM-DD HH:mm'),
    '2027-01-25 09:00',
  )
  assert.equal(boundsOf({ ...ended, ...next }).stop, null)
})

test('a copy gets what is left, and never an end in the past', () => {
  const counted = {
    ...with_(weekly, { stop: { limit: 12 } }),
    completedCount: 4,
    id: 5,
    isActive: false,
  }
  const copy = copyTask(counted, 'Copy')
  assert.deepEqual(boundsOf(copy).stop, { limit: 8 })
  assert.equal(copy.isActive, true)
  const past = with_(weekly, { stop: { date: '2020-01-01' } })
  assert.equal(
    boundsOf(copyTask({ ...past, nextDueDate: null }, 'Copy')).stop,
    null,
  )
})
