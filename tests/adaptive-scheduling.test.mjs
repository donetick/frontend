import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import i18next from 'i18next'

import { withDefaultReminders } from '../src/utils/ReminderDefaults.js'
import { hasAdaptiveReminder, reminderFields } from '../src/utils/Reminders.js'
import { describeTaskReminders } from '../src/utils/ReminderText.js'
import {
  applyTaskRules,
  copyTask,
  repeatFields,
  toTaskRequest,
} from '../src/utils/TaskDraft.js'
import { describeAdaptive } from '../src/views/ChoreEdit/detail/describeAdaptive.js'

const chores = JSON.parse(
  readFileSync(new URL('../src/i18n/locales/en/chores.json', import.meta.url)),
)
const t = await i18next.createInstance().init({
  lng: 'en',
  interpolation: { escapeValue: false },
  resources: { en: { chores } },
  showSupportNotice: false,
})
const due = '2030-04-03T03:00:00Z'
const fmt = {
  dateTime: date =>
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/New_York',
    }).format(new Date(date)),
}
const describe = (pattern, language = 'en') =>
  describeAdaptive(pattern, due, t, { fmt, language })

test('learning never treats the fallback interval as an observed habit', () => {
  const pattern = {
    type: 'learning',
    intervalDays: 7,
    confidence: 'learning',
    completions: 1,
  }
  const { evidence, suggestion, summary } = describe(pattern)
  assert.match(summary, /3 times/)
  assert.doesNotMatch(summary, /7/)
  assert.equal(evidence, '1 recent completion')
  assert.equal(suggestion, null)
  assert.match(
    describe({ ...pattern, completions: 0 }).evidence,
    /0 recent completions/,
  )
})

test('uses the supplied confidence, window, range and local suggestion independently of due time', () => {
  const pattern = {
    type: 'interval',
    intervalDays: 4.5,
    confidence: 'medium',
    completions: 24,
    typicalMinDays: 3.5,
    typicalMaxDays: 5,
    suggestedReminderAt: '2030-04-03T01:30:00Z',
  }
  assert.deepEqual(describe(pattern), {
    summary: 'About every 4.5 days',
    evidence:
      'Medium confidence · 24 recent completions · Usually 3.5–5 days apart',
    suggestion: 'Suggested reminder · 02/04/2030, 21:30',
  })
  assert.match(
    describe({ ...pattern, confidence: 'learning' }).evidence,
    /Still learning/,
  )
  assert.match(describe(pattern, 'de').summary, /4,5 Tage/)
})

test('every weekday in the set is distinct from an interval with preferred days', () => {
  const weekdays = {
    type: 'weekdays',
    intervalDays: 14,
    days: ['sunday', 'saturday'],
  }
  assert.equal(
    describe(weekdays).summary,
    'About every 14 days, usually on Saturday or Sunday',
  )
  assert.equal(
    describe({ ...weekdays, weekly: true }).summary,
    'Every Saturday and Sunday',
  )
  assert.match(
    describe({ ...weekdays, weekly: true }, 'de').summary,
    /Samstag und Sonntag/,
  )
})

test('month anchors retain the interval and cycles keep upcoming gaps in server order', () => {
  const month = describe({
    type: 'day_of_month',
    intervalDays: 61,
    dayOfMonth: 31,
    confidence: 'low',
  })
  assert.match(month.summary, /61 days.*day 31/)
  assert.equal(month.evidence, 'Low confidence')
  const cycle = describe({
    type: 'cycle',
    cycleDays: [7, 1, 2.5],
    intervalDays: 3.5,
    confidence: 'high',
  })
  assert.match(cycle.summary, /7 days → 1 day → 2.5 days/)
  assert.equal(cycle.evidence, 'High confidence')
})

test('missing or malformed observations never invent a schedule or reminder', () => {
  for (const pattern of [
    undefined,
    {},
    { type: 'future' },
    { type: 'interval' },
    { type: 'weekdays', days: ['funday'], weekly: true },
    { type: 'day_of_month', dayOfMonth: 32, intervalDays: 30 },
    { type: 'cycle', cycleDays: [1, null] },
  ]) {
    assert.equal(describe(pattern), null)
  }
  for (const suggestedReminderAt of [null, 'bad', '0', due]) {
    const result = describe({
      type: 'interval',
      intervalDays: 2,
      confidence: 'future',
      typicalMinDays: 3,
      typicalMaxDays: 3,
      suggestedReminderAt,
    })
    assert.equal(result.evidence, '')
    assert.equal(result.suggestion, null)
  }
})

const plus = { isPlus: true }
const routing = { circleGroup: true, circleGroupID: 8, completion: true }
const fixed = [
  { unit: 'h', value: -1 },
  { unit: 'm', value: 0 },
]
const adaptive = {
  id: 9,
  name: 'Plants',
  frequencyType: 'adaptive',
  nextDueDate: due,
  notification: true,
  notificationMetadata: { ...routing, adaptiveReminder: true },
}

test('an adaptive-only task stays opted in across drafts, copies and whole-task saves', () => {
  const edited = applyTaskRules({ ...adaptive, name: 'Water plants' })
  const request = toTaskRequest(
    { ...edited, adaptivePattern: { type: 'learning' } },
    plus,
  )
  assert.equal('adaptivePattern' in request, false)
  assert.equal(edited.notification, true)
  assert.equal(describeTaskReminders(edited, t), 'Adaptive early reminder')
  const copy = copyTask(edited, 'Copy')
  const payload = JSON.parse(JSON.stringify(toTaskRequest(copy, plus)))
  assert.equal(payload.notification, true)
  assert.deepEqual(payload.notificationMetadata, {
    ...adaptive.notificationMetadata,
    templates: [],
  })
  assert.deepEqual(
    withDefaultReminders(
      { ...copy, nextDueDate: null },
      { nextDueDate: due },
      { ...plus, defaults: fixed },
    ),
    { nextDueDate: due },
  )
})

test('opt-in and explicit opt-out leave fixed reminders and routing intact', () => {
  const on = reminderFields(adaptive, fixed, true)
  const task = { ...adaptive, ...on }
  assert.equal(
    describeTaskReminders(task, t),
    'Adaptive early reminder · 2 fixed reminders',
  )
  const off = reminderFields(task, fixed, false)
  const edited = toTaskRequest({ ...task, ...off }, plus)
  assert.equal(edited.notification, true)
  assert.deepEqual(edited.notificationMetadata, {
    ...routing,
    adaptiveReminder: false,
    templates: fixed,
  })
  assert.equal(
    toTaskRequest({ ...task, ...reminderFields(task, [], false) }, plus)
      .notification,
    false,
  )
  assert.equal(hasAdaptiveReminder({ ...adaptive, notification: false }), false)
  assert.equal(adaptive.notificationMetadata.adaptiveReminder, true)
})

test('leaving adaptive removes only the learned reminder and returning does not opt back in', () => {
  const next = applyTaskRules({
    ...adaptive,
    ...repeatFields(adaptive, { frequencyType: 'daily' }),
  })
  assert.equal(next.notification, false)
  assert.equal(next.notificationMetadata.adaptiveReminder, false)
  assert.equal(
    applyTaskRules({ ...next, frequencyType: 'adaptive' }).notification,
    false,
  )
  const mixed = { ...adaptive, ...reminderFields(adaptive, fixed, true) }
  const once = toTaskRequest({ ...mixed, frequencyType: 'once' }, plus)
  assert.equal(once.notification, true)
  assert.deepEqual(once.notificationMetadata, {
    ...routing,
    adaptiveReminder: false,
    templates: fixed,
  })
  assert.equal(
    toTaskRequest({ ...mixed, frequencyType: 'always' }, plus).notification,
    false,
  )
  const regular = toTaskRequest(
    { frequencyType: 'weekly', notificationMetadata: { templates: fixed } },
    plus,
  )
  assert.deepEqual(regular.notificationMetadata, { templates: fixed })
})

test('the free plan allows only the due template, including on adaptive tasks', () => {
  assert.equal(toTaskRequest(adaptive).notification, false)
  const request = toTaskRequest({
    ...adaptive,
    ...reminderFields(adaptive, fixed, true),
  })
  assert.equal(request.notification, true)
  assert.deepEqual(request.notificationMetadata, {
    ...routing,
    adaptiveReminder: false,
    templates: [fixed[1]],
  })
})
