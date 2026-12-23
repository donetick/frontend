import assert from 'node:assert/strict'
import { test } from 'node:test'

import { reminderDate, tidyReminders } from '../src/utils/Reminders.js'

test('reminders are put in order and never arrive twice', () => {
  const hour = { unit: 'h', value: -1 }
  const due = { unit: 'm', value: 0 }
  const dayAfter = { unit: 'd', value: 1 }
  assert.deepEqual(
    tidyReminders([
      dayAfter,
      due,
      hour,
      { unit: 'm', value: -60 },
      { unit: 'd', value: 0 },
    ]),
    [hour, due, dayAfter],
  )
})

test('a reminder arrives its offset away from the due date', () => {
  const due = '2030-01-03T18:00:00.000Z'
  const at = reminder => reminderDate(reminder, due).toISOString()
  assert.equal(at({ unit: 'm', value: 0 }), due)
  assert.equal(at({ unit: 'h', value: -1 }), '2030-01-03T17:00:00.000Z')
  assert.equal(at({ unit: 'd', value: 1 }), '2030-01-04T18:00:00.000Z')
})
