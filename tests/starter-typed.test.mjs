import assert from 'node:assert/strict'
import test from 'node:test'

import { parsedSchedule } from '../src/utils/QuickAddDraft.js'
import {
  hasOwnTime,
  TYPED_EXAMPLES,
  withReminderHour,
} from '../src/utils/StarterTyped.js'
import { parseTaskText } from '../src/utils/taskParser/index.js'

// Local time throughout: an hour of the day is what people pick.
const at = (...parts) => new Date(...parts).toISOString()
const NOW = new Date(2026, 11, 23, 15, 10)

const once = nextDueDate => ({ frequencyType: 'once', nextDueDate })
const endOf = (month, day, year = 2026) => at(year, month, day, 23, 59, 59)

test('every example reads as a task with a date and no leftover words', () => {
  const titles = TYPED_EXAMPLES.map(text => {
    const parsed = parseTaskText(text, { now: NOW })
    const schedule = parsedSchedule(once(null), {
      dueDate: parsed.dueDate,
      frequency: parsed.repeat?.value ?? null,
    })
    assert.ok(schedule.nextDueDate, text)
    assert.ok(parsed.highlights.length, text)
    return parsed.title
  })
  assert.deepEqual(titles, ['Call the dentist', 'Pay rent', 'Water the plants'])
})

test('only a task with a day and no time takes the reminder hour', () => {
  const timed = once(at(2026, 11, 24, 10))
  assert.equal(hasOwnTime(timed), true)
  assert.equal(withReminderHour(timed, 18, NOW), timed)

  const undated = once(null)
  assert.equal(hasOwnTime(undated), false)
  assert.equal(withReminderHour(undated, 18, NOW), undated)

  const dated = withReminderHour(once(endOf(0, 1, 2027)), 18, NOW)
  assert.equal(dated.nextDueDate, at(2027, 0, 1, 18))
  assert.equal(dated.dueDate, dated.nextDueDate)
})

test('an hour that has passed today never makes a task late', () => {
  const today = once(endOf(11, 23))
  assert.equal(withReminderHour(today, 8, NOW), today)
  assert.equal(
    withReminderHour(today, 18, NOW).nextDueDate,
    at(2026, 11, 23, 18),
  )

  const repeating = (frequencyType, frequencyMetadata = {}) =>
    withReminderHour(
      {
        frequency: 1,
        frequencyMetadata,
        frequencyType,
        nextDueDate: endOf(11, 23),
      },
      8,
      NOW,
    )
  assert.equal(repeating('daily').nextDueDate, at(2026, 11, 24, 8))
  assert.equal(repeating('weekly').nextDueDate, at(2026, 11, 30, 8))

  // Dec 23, 2026 is a Wednesday. The pattern keeps its day and gets the hour.
  const weekday = repeating('days_of_the_week', { days: ['wednesday'] })
  assert.equal(weekday.nextDueDate, at(2026, 11, 30, 8))
  assert.equal(new Date(weekday.frequencyMetadata.time).getHours(), 8)
})
