import assert from 'node:assert/strict'
import { test } from 'node:test'

import moment from 'moment'

import { moveSpans, restoreSpan } from '../src/utils/taskParser/ignored.js'
import { parseTaskText } from '../src/utils/taskParser/index.js'

// Monday morning, local time.
const now = new Date(2026, 11, 21, 10, 0, 0)
const members = [
  { displayName: 'Al', userId: 1 },
  { displayName: 'Al Smith', userId: 2 },
  { displayName: 'Bo', userId: 3 },
  { displayName: '小明', userId: 4 },
]
const labels = [
  { id: 1, name: 'New' },
  { id: 2, name: 'New Label' },
  { id: 3, name: 'daily' },
  { id: 4, name: '家' },
]
const END = '23:59:59'

const days = (...names) => ({ days: names, type: 'days_of_the_week' })
const every = (frequency, unit) => ({ frequency, type: 'interval', unit })
const nth = (day, ...occurrences) => ({ ...days(day), occurrences })

const summary = text => {
  const parsed = parseTaskText(text, { labels, members, now })
  const {
    frequency,
    frequencyMetadata: meta,
    frequencyType,
  } = parsed.repeat?.value || {}
  const repeat = {
    days_of_the_week: () => ({
      days: meta.days,
      type: frequencyType,
      ...(meta.occurrences && { occurrences: meta.occurrences }),
    }),
    day_of_the_month: () => ({
      frequency,
      months: meta.months,
      type: frequencyType,
    }),
  }[frequencyType]
  return {
    ...(parsed.assignees.length && {
      assignees: parsed.assignees.map(({ userId }) => userId),
    }),
    ...(parsed.dueDate && {
      due: moment(parsed.dueDate).format('MM-DD HH:mm:ss'),
    }),
    ...(parsed.isAnyone && { isAnyone: true }),
    ...(parsed.labels.length && { labels: parsed.labels.map(({ id }) => id) }),
    ...(parsed.points && { points: parsed.points }),
    ...(parsed.priority && { priority: parsed.priority }),
    ...(parsed.repeat && {
      repeat: repeat
        ? repeat()
        : { frequency, type: frequencyType, unit: meta.unit },
    }),
    title: parsed.title,
  }
}

const CASES = {
  repeats: [
    [
      'every monday yoga',
      { due: `12-21 ${END}`, repeat: days('Monday'), title: 'yoga' },
    ],
    [
      'Every Monday Yoga',
      { due: `12-21 ${END}`, repeat: days('Monday'), title: 'Yoga' },
    ],
    ['Every day vitamins', { repeat: every(1, 'days'), title: 'vitamins' }],
    [
      'gym every mon, wed and fri',
      {
        due: `12-21 ${END}`,
        repeat: days('Monday', 'Wednesday', 'Friday'),
        title: 'gym',
      },
    ],
    [
      'every tuesday buy wedding gift',
      {
        due: `12-22 ${END}`,
        repeat: days('Tuesday'),
        title: 'buy wedding gift',
      },
    ],
    [
      'every monday call mom on friday',
      {
        due: `12-21 ${END}`,
        repeat: days('Monday'),
        title: 'call mom on friday',
      },
    ],
    [
      'every weekday standup',
      {
        due: `12-22 ${END}`,
        repeat: days('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'),
        title: 'standup',
      },
    ],
    [
      'every weekend mow',
      { due: `12-26 ${END}`, repeat: days('Saturday', 'Sunday'), title: 'mow' },
    ],
    ['biweekly sync', { repeat: every(2, 'weeks'), title: 'sync' }],
    ['Bi-Weekly sync', { repeat: every(2, 'weeks'), title: 'sync' }],
    [
      'water plants every other month',
      { repeat: every(2, 'months'), title: 'water plants' },
    ],
    [
      'every other tuesday bins',
      { due: `12-22 ${END}`, repeat: every(2, 'weeks'), title: 'bins' },
    ],
    ['yearly checkup', { repeat: every(1, 'years'), title: 'checkup' }],
    [
      'every 2nd tuesday trash',
      { due: `01-12 ${END}`, repeat: nth('tuesday', 2), title: 'trash' },
    ],
    [
      'bins first and third monday of the month',
      { due: `12-21 ${END}`, repeat: nth('monday', 1, 3), title: 'bins' },
    ],
    [
      'pay every last friday of the month',
      { due: `12-25 ${END}`, repeat: nth('friday', -1), title: 'pay' },
    ],
    [
      'rent 1st of every month',
      { due: '01-01 23:59:59', repeat: every(1, 'months'), title: 'rent' },
    ],
    [
      'rent 1st of every month at 5pm',
      { due: '01-01 17:00:00', repeat: every(1, 'months'), title: 'rent' },
    ],
    [
      'tax 15th of april and july',
      {
        due: `04-15 ${END}`,
        repeat: {
          frequency: 15,
          months: ['April', 'July'],
          type: 'day_of_the_month',
        },
        title: 'tax',
      },
    ],
    ['every sunny day', { title: 'every sunny day' }],
    ['read chapter 5 of the book', { title: 'read chapter 5 of the book' }],
  ],
  'day ranges': [
    [
      'every mon-fri gym',
      {
        due: `12-21 ${END}`,
        repeat: days('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'),
        title: 'gym',
      },
    ],
    [
      'every sat to mon rest',
      {
        due: `12-26 ${END}`,
        repeat: days('Saturday', 'Sunday', 'Monday'),
        title: 'rest',
      },
    ],
  ],
  'pieces side by side': [
    [
      'priority 4 last friday of the month pay',
      {
        due: `12-25 ${END}`,
        priority: 4,
        repeat: nth('friday', -1),
        title: 'pay',
      },
    ],
    [
      'every mon-fri at 9am standup',
      {
        due: '12-22 09:00:00',
        repeat: days('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'),
        title: 'standup',
      },
    ],
    [
      'priority 1 last friday of the month at 5pm pay',
      {
        due: '12-25 17:00:00',
        priority: 1,
        repeat: nth('friday', -1),
        title: 'pay',
      },
    ],
  ],
  'text without spaces': [
    ['买牛奶#家', { labels: [4], title: '买牛奶' }],
    ['买牛奶@小明', { assignees: [4], title: '买牛奶' }],
    ['买牛奶*5', { points: 5, title: '买牛奶' }],
    ['!p1买牛奶', { priority: 1, title: '买牛奶' }],
    ['call bank!p1', { priority: 1, title: 'call bank' }],
    ['milk#New', { labels: [1], title: 'milk' }],
  ],
  'repeats with a date': [
    [
      'every monday yoga at 5pm',
      { due: '12-21 17:00:00', repeat: days('Monday'), title: 'yoga' },
    ],
    [
      'every monday yoga at 8am',
      { due: '12-28 08:00:00', repeat: days('Monday'), title: 'yoga' },
    ],
    [
      'every mon, wed yoga at 8am',
      {
        due: '12-23 08:00:00',
        repeat: days('Monday', 'Wednesday'),
        title: 'yoga',
      },
    ],
    [
      'every tuesday and thursday run at 6:30am',
      {
        due: '12-22 06:30:00',
        repeat: days('Tuesday', 'Thursday'),
        title: 'run',
      },
    ],
    [
      'every tuesday and thursday at 6:30am run',
      {
        due: '12-22 06:30:00',
        repeat: days('Tuesday', 'Thursday'),
        title: 'run',
      },
    ],
    [
      'every weekend mow at 10am',
      {
        due: '12-26 10:00:00',
        repeat: days('Saturday', 'Sunday'),
        title: 'mow',
      },
    ],
    [
      'every 2 weeks trash at 6pm',
      { due: '01-04 18:00:00', repeat: every(2, 'weeks'), title: 'trash' },
    ],
    [
      'every day pills at 8am',
      { due: '12-22 08:00:00', repeat: every(1, 'days'), title: 'pills' },
    ],
    [
      'every morning walk at 7am',
      {
        due: '12-22 07:00:00',
        repeat: { frequency: 1, type: 'daily', unit: 'days' },
        title: 'walk',
      },
    ],
    [
      'every other tuesday call bob friday',
      {
        due: `12-22 ${END}`,
        repeat: every(2, 'weeks'),
        title: 'call bob friday',
      },
    ],
    [
      'every 2 weeks call bob tomorrow',
      { due: `12-22 ${END}`, repeat: every(2, 'weeks'), title: 'call bob' },
    ],
    [
      'pay first monday of the month at 9am',
      { due: '01-04 09:00:00', repeat: nth('monday', 1), title: 'pay' },
    ],
    [
      'yoga every monday at 5pm',
      { due: '12-21 17:00:00', repeat: days('Monday'), title: 'yoga' },
    ],
    [
      'every 2 weeks clean starting friday',
      { due: `12-25 ${END}`, repeat: every(2, 'weeks'), title: 'clean' },
    ],
    [
      'every day walk starting from tomorrow',
      { due: `12-22 ${END}`, repeat: every(1, 'days'), title: 'walk' },
    ],
  ],
  dates: [
    [
      'call bob tomorrow about the trip from friday',
      { due: `12-22 ${END}`, title: 'call bob about the trip from friday' },
    ],
    ['Call bank tomorrow 5pm', { due: '12-22 17:00:00', title: 'Call bank' }],
    ['call bob, tomorrow', { due: `12-22 ${END}`, title: 'call bob' }],
    ['wedding wed', { due: `12-23 ${END}`, title: 'wedding' }],
    ["read today's news", { title: "read today's news" }],
    ['buy sun-dried tomatoes', { title: 'buy sun-dried tomatoes' }],
  ],
  priority: [
    ['Urgent call', { priority: 1, title: 'call' }],
    ['mail unimportant docs', { title: 'mail unimportant docs' }],
    ['priority 10 list', { title: 'priority 10 list' }],
    ['!p1 urgent call', { priority: 1, title: 'call' }],
    ['!p3 urgent call', { priority: 3, title: 'urgent call' }],
  ],
  points: [
    ['dishes *5 points', { points: 5, title: 'dishes' }],
    ['buy 2*3 boxes', { title: 'buy 2*3 boxes' }],
  ],
  'people and labels': [
    ['call @Al, please', { assignees: [1], title: 'call, please' }],
    ['call @al smith', { assignees: [2], title: 'call' }],
    ['dishes @Bo @Al Smith', { assignees: [3, 2], title: 'dishes' }],
    ['mail bob@al today', { due: `12-21 ${END}`, title: 'mail bob@al' }],
    ['dishes @anyone', { isAnyone: true, title: 'dishes' }],
    ['fix #new label door', { labels: [2], title: 'fix door' }],
    ['fix #newer door', { title: 'fix #newer door' }],
    ['clean #daily', { labels: [3], title: 'clean' }],
  ],
}

for (const [group, cases] of Object.entries(CASES)) {
  for (const [text, expected] of cases) {
    test(`${group}: ${text}`, () => {
      assert.deepEqual(summary(text), expected)
    })
  }
}

test('highlights cover exactly what left the title, without overlapping', () => {
  const text = '!p2 Yoga every Monday at 5pm #New @Bo *3'
  const { highlights, title } = parseTaskText(text, { labels, members, now })
  assert.deepEqual(
    highlights.map(({ end, start, type }) => [type, text.slice(start, end)]),
    [
      ['priority', '!p2'],
      ['repeat', 'every Monday'],
      ['dueDate', 'at 5pm'],
      ['label', '#New'],
      ['assignee', '@Bo'],
      ['points', '*3'],
    ],
  )
  assert.equal(title, 'Yoga')
})

test('the lists passed in are left in their order', () => {
  const people = [...members]
  parseTaskText('call @Al Smith', { members: people, now })
  assert.deepEqual(people, members)
})

test('a monthly day stays inside short months and ahead of now', () => {
  const due = (text, at) =>
    moment(parseTaskText(text, { now: at }).dueDate).format('MM-DD HH:mm')
  const february = new Date(2027, 1, 10, 10)

  assert.equal(due('rent 31st of every month', february), '02-28 23:59')
  assert.equal(due('rent 30th of every month', february), '02-28 23:59')
  assert.equal(due('rent 21st of every month at 9am', now), '01-21 09:00')
  assert.equal(
    due('rent 31st of every month at 9am', new Date(2027, 1, 28, 10)),
    '03-31 09:00',
  )
})

const spanOf = (text, word, type = 'dueDate') => {
  const start = text.indexOf(word)
  return { end: start + word.length, start, type }
}
const wordsOf = (text, spans) =>
  spans.map(({ end, start }) => text.slice(start, end))

test('an ignored word stays in the title and lets the next match through', () => {
  const read = (text, ...words) => {
    const { dueDate, highlights, title } = parseTaskText(text, {
      ignored: words.map(word => spanOf(text, word)),
      now,
    })
    return {
      due: dueDate && moment(dueDate).format('MM-DD'),
      found: wordsOf(text, highlights),
      title,
    }
  }
  assert.equal(read('Call April on Monday').title, 'Call on Monday')
  assert.deepEqual(read('Call April on Monday', 'April'), {
    due: '12-21',
    found: ['on Monday'],
    title: 'Call April',
  })
  assert.deepEqual(read('Call April', 'April'), {
    due: null,
    found: [],
    title: 'Call April',
  })
})

test('every kind of match can be ignored', () => {
  const text = '!p2 Yoga every Monday #New @Bo *3'
  const all = parseTaskText(text, { labels, members, now })
  assert.equal(all.highlights.length, 5)
  const none = parseTaskText(text, {
    ignored: all.highlights,
    labels,
    members,
    now,
  })
  assert.deepEqual(none, {
    assignees: [],
    dueDate: null,
    highlights: [],
    isAnyone: false,
    labels: [],
    points: null,
    priority: 0,
    repeat: null,
    title: text,
  })
})

test('ignoring one occurrence leaves the same word elsewhere alone', () => {
  const text = 'urgent call about urgent'
  const { highlights, priority, title } = parseTaskText(text, {
    ignored: [spanOf(text, 'urgent')],
    now,
  })
  assert.equal(priority > 0, true)
  assert.deepEqual(
    highlights.map(({ start }) => start),
    [18],
  )
  assert.equal(title, 'urgent call about')
})

test('ignored ranges follow their word until an edit touches it', () => {
  // "|" is the caret after the edit.
  const move = (before, edited) => {
    const caret = edited.indexOf('|')
    const after = edited.replace('|', '')
    const moved = moveSpans([spanOf(before, 'April')], before, after, caret)
    return moved.map(({ start }) => start)
  }
  assert.deepEqual(move('Call April', 'Please| Call April'), [12])
  assert.deepEqual(move('Call April', '|April'), [0])
  assert.deepEqual(move('Call April', 'Call April |'), [5])
  assert.deepEqual(move('Call April', 'Call April, now|'), [5])
  assert.deepEqual(move('Call April', 'Call Apri|'), [])
  assert.deepEqual(move('Call April', 'Call Apr|l'), [])
  assert.deepEqual(move('Call April', 'Call Aprils|'), [])
  assert.deepEqual(move('Call April', 'Call xA|pril'), [])
  assert.deepEqual(move('Call April', 'Call|April'), [])
  assert.deepEqual(move('Call April', '|'), [])
  // The caret tells which of two equal words is the new one.
  assert.deepEqual(move('April', 'April |April'), [6])
  assert.deepEqual(move('April', 'April April|'), [0])
})

test('asking for a word back makes a match that beats it just a word', () => {
  const restore = (text, ...words) => {
    const ignored = words.map(word => spanOf(text, word))
    const find = spans =>
      parseTaskText(text, { ignored: spans, now }).highlights
    const next = restoreSpan(ignored, ignored[0], find)
    return { found: wordsOf(text, find(next)), ignored: wordsOf(text, next) }
  }
  assert.deepEqual(restore('Call April on Monday', 'April'), {
    found: ['April'],
    ignored: [],
  })
  assert.deepEqual(restore('Today call April', 'April'), {
    found: ['April'],
    ignored: ['Today'],
  })
  // Nothing to find there anymore: it is only no longer ignored.
  assert.deepEqual(restore('Today call Bob', 'Bob'), {
    found: ['Today'],
    ignored: [],
  })
})
