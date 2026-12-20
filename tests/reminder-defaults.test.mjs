import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'

import {
  getDefaultReminders,
  withDefaultReminders,
} from '../src/utils/ReminderDefaults.js'

const store = value => {
  globalThis.localStorage = { getItem: () => value }
}
afterEach(() => {
  delete globalThis.localStorage
})

const onDue = { unit: 'm', value: 0 }
const dayBefore = { unit: 'd', value: -1 }
const dated = { nextDueDate: '2030-01-02T10:00:00.000Z' }

test('the default is on due until another one is saved', () => {
  store(null)
  assert.deepEqual(getDefaultReminders(), [onDue])
  store('not json')
  assert.deepEqual(getDefaultReminders(), [onDue])
  store('[]')
  assert.deepEqual(getDefaultReminders(), [])
  store('[{"value":1,"unit":"days","type":"before"}]')
  assert.deepEqual(getDefaultReminders(), [dayBefore])
})

test('a first due date brings the default reminders', () => {
  const options = { defaults: [dayBefore, onDue], isPlus: true }
  const added = withDefaultReminders({ nextDueDate: null }, dated, options)
  assert.equal(added.notification, true)
  assert.deepEqual(added.notificationMetadata.templates, [dayBefore, onDue])

  const free = withDefaultReminders({}, dated, { ...options, isPlus: false })
  assert.deepEqual(free.notificationMetadata.templates, [onDue])
})

test('reminders are left alone otherwise', () => {
  const options = { defaults: [onDue], isPlus: true }
  // Moving a date must not bring back reminders someone removed.
  assert.equal(withDefaultReminders(dated, dated, options), dated)
  const own = { notificationMetadata: { templates: [dayBefore] } }
  assert.equal(withDefaultReminders(own, dated, options), dated)
  const noDate = { nextDueDate: null }
  assert.equal(withDefaultReminders({}, noDate, options), noDate)
  assert.equal(
    withDefaultReminders({}, dated, { defaults: [], isPlus: true }),
    dated,
  )
})
