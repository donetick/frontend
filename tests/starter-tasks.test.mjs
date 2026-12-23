import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildStarterSuggestions,
  HOUSEHOLD_TYPES,
  scheduleStarterDue,
  STARTER_INTERESTS,
  starterDueDate,
  starterImportText,
} from '../src/data/starterTasks.js'
import { ON_DUE } from '../src/utils/ReminderDefaults.js'
import { buildImportPayload } from '../src/utils/taskImport/buildImportPayload.js'
import {
  parseTaskImportDocument,
  resolveTaskImport,
} from '../src/utils/taskImport/parseTaskImport.js'

const everything = STARTER_INTERESTS.filter(interest => interest !== 'todos')

test('every starter pick resolves through the real import parser', () => {
  // One interest at a time gets the deepest list (up to 4 picks), and the
  // shared homes add their staples on top.
  for (const interest of everything) {
    for (const household of HOUSEHOLD_TYPES) {
      const suggestions = buildStarterSuggestions({
        household,
        interests: [interest],
      })
      assert.ok(suggestions.length, `${interest} has suggestions`)
      for (const item of suggestions) {
        assert.doesNotMatch(item.title, /\{\{|—\s*$/, item.title)
      }
      const document = parseTaskImportDocument(
        starterImportText(suggestions, new Date('2026-12-06T10:00:00')),
      )
      const { errors, tasks } = resolveTaskImport(document, {
        referenceDate: new Date('2026-12-06T10:00:00'),
      })
      assert.deepEqual(errors, [], `${interest}/${household}`)
      assert.equal(tasks.length, suggestions.length)
    }
  }
})

// Every combination of answers, so the rules hold for any list, not a sample.
const everyCombination = () => {
  const combos = []
  for (let mask = 1; mask < 1 << everything.length; mask++) {
    const interests = everything.filter((_, i) => mask & (1 << i))
    for (const household of [null, ...HOUSEHOLD_TYPES]) {
      combos.push({ household, interests })
    }
  }
  return combos
}

test('every combination gives a short, sound list', () => {
  for (const answers of everyCombination()) {
    const label = `${answers.household}/${answers.interests.join(',')}`
    const suggestions = buildStarterSuggestions(answers)
    const selected = suggestions.filter(item => item.selected)

    assert.ok(suggestions.length && suggestions.length <= 8, label)
    assert.equal(selected.length, Math.min(5, suggestions.length), label)
    // Exactly one ticked task due today, and nothing else is.
    assert.equal(suggestions.filter(item => item.due === 0).length, 1, label)
    assert.ok(
      selected.some(item => item.due === 0),
      label,
    )
    // No duplicates, at most one daily habit.
    assert.equal(
      new Set(suggestions.map(item => item.key)).size,
      suggestions.length,
      label,
    )
    assert.ok(suggestions.filter(item => item.cadence === 1).length <= 1, label)
    // Every picked interest is there, ticked, when there is room for it.
    const ticked = new Set(selected.map(item => item.interest))
    answers.interests
      .slice(0, 5)
      .forEach(interest =>
        assert.ok(ticked.has(interest), `${label} misses ${interest}`),
      )
    // Ticked first, each group soonest first.
    const order = suggestions.map(item => [!item.selected, item.due])
    const sorted = [...order].sort((a, b) => a[0] - b[0] || a[1] - b[1])
    assert.deepEqual(order, sorted, label)
  }
})

test('shared chores only for shared homes that asked about the home', () => {
  const trash = list => list.some(item => /trash/i.test(item.title))
  assert.ok(
    trash(
      buildStarterSuggestions({ household: 'family', interests: ['cleaning'] }),
    ),
  )
  assert.ok(
    !trash(
      buildStarterSuggestions({ household: 'solo', interests: ['cleaning'] }),
    ),
  )
  assert.ok(
    !trash(
      buildStarterSuggestions({
        household: 'partner',
        interests: ['car', 'money'],
      }),
    ),
  )
})

test('a duplicate falls through to the next candidate, not a lost slot', () => {
  // The dishwasher filter sits in both kitchen and appliances.
  const suggestions = buildStarterSuggestions({
    household: 'solo',
    interests: ['kitchen', 'appliances'],
  })
  assert.equal(suggestions.length, 6)
  assert.equal(
    suggestions.filter(i => /dishwasher filter/i.test(i.title)).length,
    1,
  )
})

test('first due dates follow the cadence', () => {
  const suggestions = buildStarterSuggestions({
    household: 'solo',
    interests: ['documents'],
  })
  for (const item of suggestions.filter(item => item.due > 0)) {
    if (item.cadence <= 14) assert.ok(item.due <= 6, item.title)
    if (item.cadence > 31) assert.ok(item.due >= 5, item.title)
  }
})

test('unticking the task due today hands today to another ticked one', () => {
  const suggestions = buildStarterSuggestions({
    household: 'solo',
    interests: ['cleaning'],
  })
  const today = suggestions.find(item => item.due === 0)
  const next = scheduleStarterDue(
    suggestions.map(item =>
      item === today ? { ...item, selected: false } : item,
    ),
  )
  assert.deepEqual(
    next.map(item => item.key),
    suggestions.map(item => item.key),
  )
  const newToday = next.filter(item => item.due === 0)
  assert.equal(newToday.length, 1)
  assert.ok(newToday[0].selected)
  assert.notEqual(newToday[0].key, today.key)
})

test('to-dos alone has nothing to suggest', () => {
  assert.deepEqual(
    buildStarterSuggestions({ household: 'solo', interests: ['todos'] }),
    [],
  )
})

test('due dates are spread from today as calendar days', () => {
  const [item] = buildStarterSuggestions({
    household: 'solo',
    interests: ['car'],
  })
  const { tasks } = JSON.parse(
    starterImportText([{ ...item, due: 4 }], new Date(2026, 11, 30)),
  )
  assert.equal(
    new Date(tasks[0].due).getTime(),
    new Date(2027, 0, 3, 18).getTime(),
  )
})

test('starter tasks are due at the hour picked for reminders', () => {
  const now = new Date(2026, 11, 23, 15, 10)
  const due = (days, hour) => starterDueDate({ due: days }, now, hour).getTime()
  assert.equal(due(0), new Date(2026, 11, 23, 18).getTime())
  assert.equal(due(0, 20), new Date(2026, 11, 23, 20).getTime())
  // 8am has passed, so today's task starts tomorrow. The others don't move.
  assert.equal(due(0, 8), new Date(2026, 11, 24, 8).getTime())
  assert.equal(due(2, 8), new Date(2026, 11, 25, 8).getTime())
})

test('a starter task keeps its hour and reminder in the saved task', () => {
  const now = new Date(2026, 11, 23, 15, 10)
  const picked = buildStarterSuggestions({
    household: 'family',
    interests: ['kitchen', 'cleaning'],
  }).filter(item => item.selected)
  const { errors, tasks } = resolveTaskImport(
    parseTaskImportDocument(starterImportText(picked, now, 20)),
    { referenceDate: now },
  )
  assert.deepEqual(errors, [])
  for (const task of tasks) {
    const payload = buildImportPayload(task, {
      labelIds: [],
      projectId: 'default',
      reminders: [ON_DUE],
      userId: 1,
    })
    assert.equal(new Date(payload.nextDueDate).getHours(), 20)
    assert.equal(payload.notification, true)
    assert.deepEqual(payload.notificationMetadata.templates, [ON_DUE])
  }
})
