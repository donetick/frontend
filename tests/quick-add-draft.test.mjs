import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

import { transformSync } from '@swc/core'
import moment from 'moment'

import { sanitizeRemindersForPlan } from '../src/utils/entitlements.js'
import * as quickAddDraft from '../src/utils/QuickAddDraft.js'
import {
  applyParsedText,
  cardRepeatFields,
  cardRepeatValue,
  parsedSchedule,
  photoDescriptionHtml,
  photoDueDay,
  voiceOverrideFields,
} from '../src/utils/QuickAddDraft.js'
import { boundsOf } from '../src/utils/RepeatBounds.js'
import { newTask } from '../src/utils/TaskDraft.js'
import { parseTaskText } from '../src/utils/taskParser/index.js'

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
  const { repeat, title } = parseTaskText('Trash every weekday')
  assert.equal(repeat.value.frequencyType, 'days_of_the_week')
  assert.equal(repeat.value.frequencyMetadata.days.length, 5)
  assert.equal(title, 'Trash')
  assert.deepEqual(
    parseTaskText('Mow every weekend').repeat.value.frequencyMetadata.days,
    ['Saturday', 'Sunday'],
  )
  assert.equal(
    parseTaskText('Mow every week').repeat.value.frequencyMetadata.unit,
    'weeks',
  )
})

test('repeat days leave the time after them to the due date', () => {
  const { dueDate, repeat, title } = parseTaskText(
    'Trash every monday and friday at 7:30pm',
  )
  assert.deepEqual(repeat.value.frequencyMetadata.days, ['Monday', 'Friday'])
  assert.equal(moment(dueDate).format('HH:mm'), '19:30')
  assert.ok([1, 5].includes(moment(dueDate).day()))
  assert.equal(title, 'Trash')
})

test('a time typed after a repeat was already read still counts', () => {
  const now = new Date(2030, 4, 2, 8)
  const read = raw => {
    const { dueDate, highlights, repeat, title } = parseTaskText(raw, { now })
    return {
      ...nothing,
      dueDate,
      frequency: repeat.value,
      highlights,
      raw,
      title,
    }
  }
  const first = applyParsedText(
    blank(),
    read('Trash every 2 days'),
    {},
    context,
  )
  const { task } = applyParsedText(
    first.task,
    read('Trash every 2 days at 9am'),
    first.applied,
    context,
  )
  assert.equal(day(task.nextDueDate), '2030-05-04 09:00:00')
  assert.equal(day(task.frequencyMetadata.time), '2030-05-04 09:00:00')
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

const NOW = new Date(2030, 4, 1, 8)
const read = (raw, ...ignored) => {
  const parsed = parseTaskText(raw, {
    ignored: ignored.map(word => ({
      end: raw.indexOf(word) + word.length,
      start: raw.indexOf(word),
    })),
    labels: context.labels,
    now: NOW,
  })
  return {
    ...parsed,
    frequency: parsed.repeat?.value ?? null,
    labelIds: parsed.labels.map(({ id }) => id),
    raw,
  }
}
const apply = (raw, start = blank()) =>
  applyParsedText(start, read(raw), {}, context)
const dismiss = ({ applied, task }, raw, ...words) =>
  applyParsedText(task, read(raw, ...words), applied, {
    ...context,
    keepPicked: true,
  }).task

test('dismissing a word undoes what it set and keeps it in the name', () => {
  const task = dismiss(apply('Call April !p2'), 'Call April !p2', 'April')
  assert.equal(task.name, 'Call April')
  assert.equal(task.nextDueDate, null)
  assert.deepEqual(task.notificationMetadata.templates, [])
  assert.equal(task.priority, 2)
})

test('dismissing a date brings out the next one, unless one was picked', () => {
  const text = 'Call April on Monday'
  const first = apply(text)
  const withDate = nextDueDate => ({
    ...first,
    task: { ...first.task, nextDueDate },
  })
  const monday = '2030-05-06 23:59:59'
  assert.equal(day(dismiss(first, text, 'April').nextDueDate), monday)
  // Clearing the date came before finding out the word can be dismissed.
  assert.equal(day(dismiss(withDate(null), text, 'April').nextDueDate), monday)

  const picked = '2030-06-01T10:00:00.000Z'
  const kept = dismiss(withDate(picked), text, 'April')
  assert.equal(kept.nextDueDate, picked)
  assert.equal(kept.name, 'Call April')
})

test('a picked date keeps its reminders when the typed one goes', () => {
  const first = apply('Call April')
  assert.equal(first.task.notificationMetadata.templates.length, 1)
  const nextDueDate = '2030-06-01T10:00:00.000Z'
  const task = dismiss(
    { ...first, task: { ...first.task, nextDueDate } },
    'Call April',
    'April',
  )
  assert.equal(task.nextDueDate, nextDueDate)
  assert.equal(task.notification, true)
  assert.equal(task.notificationMetadata.templates.length, 1)
})

test('a picked priority stays when another word would set one', () => {
  const text = '!p1 urgent !p3'
  const first = apply(text)
  const task = dismiss(
    { ...first, task: { ...first.task, priority: 4 } },
    text,
    '!p1',
  )
  assert.equal(task.priority, 4)
})

test('dismissing a label leaves the ones added by hand', () => {
  const text = 'Mop #Home #Bills'
  const first = apply(text)
  const byHand = { id: 9, name: 'Mine' }
  const labelsV2 = [...first.task.labelsV2, byHand]
  const task = dismiss(
    { ...first, task: { ...first.task, labelsV2 } },
    text,
    '#Home',
  )
  assert.deepEqual(task.labelsV2.map(({ id }) => id).sort(), [6, 9])
  assert.equal(task.name, 'Mop #Home')
})

// The real parser of both Quick Add and voice, reading text at a fixed time.
const now = new Date(2030, 4, 1, 10)
const loadVoiceTask = () => {
  const path = '../src/views/components/VoiceToTask/parseVoiceTask.js'
  const { code } = transformSync(
    readFileSync(new URL(path, import.meta.url), 'utf8'),
    {
      jsc: { parser: { syntax: 'ecmascript' }, target: 'es2022' },
      module: { type: 'commonjs' },
    },
  )
  const modules = {
    '../../../utils/entitlements': { sanitizeRemindersForPlan },
    '../../../utils/Helpers': { isPlusAccount: () => false },
    '../../../utils/QuickAddDraft': quickAddDraft,
    '../../../utils/taskParser': {
      parseTaskText: (text, options) =>
        parseTaskText(text, { ...options, now }),
    },
    '../../../utils/UUID': { generateUUID: () => 'id' },
    moment: { __esModule: true, default: moment },
  }
  const exports = {}
  vm.runInThisContext(`(exports, require) => {${code}\n}`)(
    exports,
    name => modules[name],
  )
  return exports
}
const { buildChorePayload, parseVoiceTask } = loadVoiceTask()
const quickAdd = (raw, task = blank(), applied = {}) =>
  applyParsedText(task, parseVoiceTask(raw), applied, context)
const payload = (raw, overrides) =>
  buildChorePayload(
    { ...parseVoiceTask(raw), ...overrides },
    { projectId: 'default', userProfile: { id: 1 } },
  )
const schedule = task => ({
  ...boundsOf(task),
  due: moment(task.nextDueDate).format('YYYY-MM-DD'),
  type: task.frequencyType,
})

for (const [raw, expected] of [
  [
    'pills every day starting tomorrow for 10 days',
    {
      due: '2030-05-02',
      season: null,
      stop: { date: '2030-05-11' },
      type: 'daily',
    },
  ],
  [
    'yoga every week starting tomorrow 6 times',
    { due: '2030-05-02', season: null, stop: { limit: 6 }, type: 'weekly' },
  ],
  [
    'yoga every friday until june',
    {
      due: '2030-05-03',
      season: null,
      stop: { date: '2030-05-31' },
      type: 'days_of_the_week',
    },
  ],
  [
    'mow every 2 weeks from july to october',
    {
      due: '2030-07-01',
      season: { end: '10-31', start: '07-01' },
      stop: null,
      type: 'interval',
    },
  ],
  [
    'clean every month from july to october',
    {
      due: '2030-07-01',
      season: { end: '10-31', start: '07-01' },
      stop: null,
      type: 'monthly',
    },
  ],
]) {
  test(`limits reach the draft and the voice payload: ${raw}`, () => {
    assert.deepEqual(schedule(quickAdd(raw).task), expected)
    assert.deepEqual(schedule(payload(raw)), expected)
  })
}

test('editing or deleting a limit in the text updates the draft', () => {
  const start = 'pills every day starting tomorrow'
  const ten = quickAdd(`${start} for 10 days`)
  const five = quickAdd(`${start} for 5 days`, ten.task, ten.applied)
  assert.deepEqual(boundsOf(five.task).stop, { date: '2030-05-06' })
  const none = quickAdd(start, five.task, five.applied)
  assert.equal(boundsOf(none.task).stop, null)
  assert.equal(none.task.frequencyType, 'daily')
})

test('a length counts from a date that was picked before', () => {
  const picked = {
    ...blank(),
    nextDueDate: moment('2030-06-10T23:59:59').toISOString(),
  }
  const { task } = quickAdd('pills every day for 10 days', picked)
  assert.equal(day(task.nextDueDate), '2030-06-10 23:59:59')
  assert.deepEqual(boundsOf(task).stop, { date: '2030-06-19' })
})

test('a limit in the text wins over one the draft had', () => {
  const daily = quickAdd('pills every day starting tomorrow 3 times').task
  const { task } = quickAdd('pills every day starting tomorrow 6 times', daily)
  assert.deepEqual(boundsOf(task).stop, { limit: 6 })
})

test('a date picked on a voice card is not past the end', () => {
  const chore = payload('pills every day until may 5', {
    dueDate: '2030-05-20T23:59:59',
  })
  assert.deepEqual(boundsOf(chore).stop, { date: '2030-05-20' })
})

test('the repeat picker of a voice card keeps the limits', () => {
  const card = cardRepeatValue(parseVoiceTask('pills every day 6 times'))
  assert.deepEqual(boundsOf(card).stop, { limit: 6 })
})

for (const limit of [
  '6 times',
  'until june',
  'for 10 days',
  'from july to october',
]) {
  test(`dismissing "${limit}" keeps the daily repeat and restores the words`, () => {
    const raw = `water every day starting tomorrow ${limit}`
    const parsed = parseVoiceTask(raw)
    const match = parsed.highlights.find(
      ({ start, end }) => raw.slice(start, end) === limit,
    )
    assert.equal(match.type, 'repeat')
    const first = quickAdd(raw)
    const ignored = parseVoiceTask(raw, { ignored: [match] })
    const next = applyParsedText(first.task, ignored, first.applied, {
      ...context,
      keepPicked: true,
    })
    assert.equal(next.task.name, `water ${limit}`)
    assert.deepEqual(schedule(next.task), {
      due: '2030-05-02',
      season: null,
      stop: null,
      type: 'daily',
    })
    const restored = quickAdd(raw, next.task, next.applied)
    assert.deepEqual(schedule(restored.task), schedule(first.task))
  })
}
