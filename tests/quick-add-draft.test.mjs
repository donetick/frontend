import assert from 'node:assert/strict'
import { test } from 'node:test'

import * as chrono from 'chrono-node'
import moment from 'moment'

import {
  applyParsedText,
  cardRepeatFields,
  cardRepeatValue,
  isUsableRepeat,
  normalizeRepeat,
  parsedSchedule,
  photoDescriptionHtml,
  photoDueDay,
  voiceOverrideFields,
} from '../src/utils/QuickAddDraft.js'
import { newTask } from '../src/utils/TaskDraft.js'
import { parseDueDate, parseRepeatV2 } from '../src/utils/TaskParsers.js'

const context = {
  isPlus: false,
  labels: [
    { id: 5, name: 'Home' },
    { id: 6, name: 'Bills' },
  ],
}
const blank = () => newTask({ userId: 1 })
const nothing = {
  assignees: [],
  dueDate: null,
  frequency: null,
  highlights: [],
  isAnyone: false,
  labelIds: [],
  points: null,
  priority: 0,
  raw: '',
  title: '',
}
const day = value => moment(value).format('YYYY-MM-DD HH:mm:ss')
const typed = (raw, word, type, fields) => ({
  ...nothing,
  highlights: word
    ? [{ end: raw.indexOf(word) + word.length, start: raw.indexOf(word), type }]
    : [],
  raw,
  ...fields,
})
const tomorrow = raw =>
  typed(raw, 'tomorrow', 'dueDate', {
    dueDate: '2030-05-02T23:59:59',
    title: 'Bins',
  })

test('a picked date survives more typing, a new date in the text wins', () => {
  const first = applyParsedText(blank(), tomorrow('Bins tomorrow'), {}, context)
  assert.equal(day(first.task.nextDueDate), '2030-05-02 23:59:59')
  const picked = { ...first.task, nextDueDate: '2030-06-01T10:00:00.000Z' }
  const more = applyParsedText(
    picked,
    tomorrow('Bins tomorrow ok'),
    first.applied,
    context,
  )
  assert.equal(more.task.nextDueDate, picked.nextDueDate)
  const other = applyParsedText(
    more.task,
    typed('Bins friday', 'friday', 'dueDate', {
      dueDate: '2030-05-03T23:59:59',
    }),
    more.applied,
    context,
  )
  assert.equal(day(other.task.nextDueDate), '2030-05-03 23:59:59')
})

test('deleting a word takes back what it set, and nothing else', () => {
  const start = { ...blank(), labelsV2: [context.labels[0]] }
  const set = applyParsedText(
    start,
    {
      ...tomorrow('tomorrow'),
      assignees: [{ userId: 2 }],
      labelIds: [6],
      priority: 2,
    },
    {},
    context,
  )
  assert.equal(set.task.assignedTo, 2)
  assert.equal(set.task.labelsV2.length, 2)
  assert.equal(set.task.notificationMetadata.templates.length, 1)
  const changed = { ...set.task, priority: 4 }
  const { applied, task } = applyParsedText(
    changed,
    nothing,
    set.applied,
    context,
  )
  assert.equal(task.nextDueDate, null)
  assert.equal(task.assignedTo, 1)
  assert.deepEqual(task.labelsV2, [context.labels[0]])
  assert.deepEqual(task.notificationMetadata.templates, [])
  assert.equal(task.priority, 4)
  assert.deepEqual(applied, {})
})

test('a typed repeat becomes one the pickers know, with a date and no made-up time', () => {
  const frequency = {
    frequency: 1,
    frequencyMetadata: {
      days: [],
      months: [],
      time: new Date().toISOString(),
      unit: 'weeks',
    },
    frequencyType: 'interval',
  }
  const { task } = applyParsedText(
    blank(),
    typed('Bins weekly', 'weekly', 'repeat', { frequency }),
    {},
    context,
  )
  assert.equal(task.frequencyType, 'weekly')
  assert.equal(day(task.nextDueDate), moment().format('YYYY-MM-DD 23:59:59'))

  const monday = applyParsedText(
    blank(),
    typed('every monday', 'every monday', 'repeat', {
      frequency: {
        ...frequency,
        frequencyMetadata: { ...frequency.frequencyMetadata, days: ['Monday'] },
        frequencyType: 'days_of_the_week',
      },
    }),
    {},
    context,
  ).task
  assert.deepEqual(monday.frequencyMetadata.days, ['monday'])
  assert.equal(moment(monday.nextDueDate).day(), 1)
  assert.equal(moment(monday.nextDueDate).format('HH:mm'), '23:59')
})

test('"2 of those" is not a repeat', () => {
  const repeat = normalizeRepeat({
    frequency: 2,
    frequencyMetadata: { days: [], months: [], unit: 'days' },
    frequencyType: 'day_of_the_month',
  })
  assert.equal(isUsableRepeat(repeat), false)
  assert.equal(isUsableRepeat(normalizeRepeat(null)), false)
})

test('voice card choices win over what was said', () => {
  const { task } = applyParsedText(
    blank(),
    tomorrow('Bins tomorrow'),
    {},
    context,
  )
  assert.equal(
    voiceOverrideFields(task, { dueDate: null }, context).nextDueDate,
    null,
  )
  assert.deepEqual(
    voiceOverrideFields(task, { labelIds: [6] }, context).labelsV2,
    [context.labels[1]],
  )
  assert.equal(
    voiceOverrideFields(task, { isAnyone: true }, context).assignStrategy,
    'no_assignee',
  )
})

test('usual people who cannot see the project are left out', () => {
  const project = { created_by: 1, id: 3, isPrivate: true }
  const task = newTask({
    defaults: { assignees: [{ userId: 2 }] },
    project,
    userId: 1,
  })
  assert.deepEqual(task.assignees, [{ userId: 1 }])
})

test('a date read from a photo keeps its calendar day', () => {
  const read = value => photoDueDay(value)?.format('YYYY-MM-DD')
  assert.equal(read('2030-05-02'), '2030-05-02')
  assert.equal(read('2030-05-02T00:00:00Z'), '2030-05-02')
  assert.equal(read('May 2, 2030'), '2030-05-02')
  assert.equal(photoDueDay('2030-13-45'), null)
  assert.equal(photoDueDay('soon'), null)
  assert.equal(photoDueDay(null), null)
})

test('text from a photo keeps its lines and never becomes markup', () => {
  assert.equal(
    photoDescriptionHtml(' Ref 12 & 13\n\n<img src=x> '),
    '<p>Ref 12 &amp; 13</p><p>&lt;img src=x&gt;</p>',
  )
})

const weekdays = {
  frequency: 1,
  frequencyMetadata: {
    days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    // What the parser stamps: now, which nobody asked for.
    time: new Date().toISOString(),
  },
  frequencyType: 'days_of_the_week',
}

test('"every weekday" is Monday to Friday, not weekly', () => {
  const { cleanedSentence, result } = parseRepeatV2('Trash every weekday')
  assert.equal(result.frequencyType, 'days_of_the_week')
  assert.equal(result.frequencyMetadata.days.length, 5)
  assert.equal(cleanedSentence, 'Trash')
  assert.deepEqual(
    parseRepeatV2('Mow every weekend').result.frequencyMetadata.days,
    ['Saturday', 'Sunday'],
  )
  assert.equal(
    parseRepeatV2('Mow every week').result.frequencyMetadata.unit,
    'weeks',
  )
})

test('repeat days leave the time after them to the due date', () => {
  const { cleanedSentence, result } = parseRepeatV2(
    'Trash every monday and friday at 7:30pm',
  )
  assert.deepEqual(result.frequencyMetadata.days, ['Monday', 'Friday'])
  assert.equal(cleanedSentence, 'Trash  at 7:30pm')
  assert.equal(parseDueDate('Trash at 7:30pm', chrono).isTimeOnly, true)
  assert.equal(parseDueDate('Trash tomorrow 7pm', chrono).isTimeOnly, false)
})

test('a time typed after a repeat was already read still counts', () => {
  const raw = 'Trash every 2 days'
  const frequency = {
    frequency: 2,
    frequencyMetadata: { unit: 'days' },
    frequencyType: 'interval',
  }
  const first = applyParsedText(
    blank(),
    typed(raw, 'every 2 days', 'repeat', { frequency }),
    {},
    context,
  )
  // The date overlaps the repeat, so it has no highlight of its own.
  const { task } = applyParsedText(
    first.task,
    typed(`${raw} at 9am`, 'every 2 days', 'repeat', {
      dueDate: '2030-05-02T09:00:00',
      dueDateText: '2 days at 9am',
      frequency,
    }),
    first.applied,
    context,
  )
  assert.equal(day(task.nextDueDate), '2030-05-02 09:00:00')
  assert.equal(day(task.frequencyMetadata.time), '2030-05-02 09:00:00')
})

test('a parsed schedule repeats at the time it is due', () => {
  const once = { frequencyType: 'once', nextDueDate: null }
  const timed = parsedSchedule(once, {
    dueDate: '2030-05-02T09:00:00',
    frequency: weekdays,
  })
  assert.equal(day(timed.nextDueDate), '2030-05-02 09:00:00')
  assert.equal(day(timed.frequencyMetadata.time), '2030-05-02 09:00:00')
  const untimed = parsedSchedule(once, { dueDate: null, frequency: weekdays })
  assert.equal(moment(untimed.nextDueDate).format('HH:mm'), '23:59')
  assert.equal(
    moment(untimed.frequencyMetadata.time).toISOString(),
    untimed.nextDueDate,
  )
})

test('a voice card has one time of day, whichever picker sets it', () => {
  const picked = cardRepeatFields(
    {
      ...weekdays,
      frequencyMetadata: {
        ...weekdays.frequencyMetadata,
        time: moment('2030-01-01T07:00').format(),
      },
    },
    '2030-05-02T09:00:00',
  )
  assert.equal(picked.dueDate, '2030-05-02T07:00:00')
  const shown = cardRepeatValue({ ...picked, dueDate: '2030-05-02T10:00:00' })
  assert.equal(moment(shown.frequencyMetadata.time).format('HH:mm'), '10:00')
})

test('taking back the typed date leaves a picked repeat one to start from', () => {
  const first = applyParsedText(blank(), tomorrow('Bins tomorrow'), {}, context)
  const { task } = applyParsedText(
    { ...first.task, frequencyType: 'daily' },
    { ...nothing, raw: 'Bins', title: 'Bins' },
    first.applied,
    context,
  )
  assert.equal(day(task.nextDueDate), moment().format('YYYY-MM-DD 23:59:59'))
})
