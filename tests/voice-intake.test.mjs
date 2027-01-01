import assert from 'node:assert/strict'
import { test } from 'node:test'

import { parseTaskText } from '../src/utils/taskParser/index.js'
import { applyVoiceUtterance } from '../src/views/components/VoiceToTask/voiceIntake.js'

const now = new Date(2026, 11, 21, 10)
const members = [
  { userId: 1, displayName: 'Sarah Miller' },
  { userId: 2, displayName: 'Alex Smith' },
  { userId: 3, displayName: 'Alex Jones' },
]
const labels = [
  { id: 1, name: 'Home' },
  { id: 2, name: 'Home Office' },
  { id: 3, name: 'Buy and Sell' },
]
const parse = ({ text }) => parseTaskText(text, { labels, members, now })
const speak = (raw, { activeId, segments = [] } = {}, held = false) =>
  applyVoiceUtterance(segments, raw, {
    activeId,
    held,
    members,
    now,
    userLabels: labels,
  })
const titles = state => state.segments.map(s => parse(s).title)

test('one breath becomes ordered tasks with distinct schedules', () => {
  const state = speak(
    'Okay so um I need to buy milk and eggs, then call Mom tomorrow at five thirty PM and pay rent by Friday.',
  )
  assert.deepEqual(titles(state), ['buy milk and eggs', 'call Mom', 'pay rent'])
  const [milk, call, rent] = state.segments.map(parse)
  assert.equal(milk.dueDate, null)
  assert.deepEqual(call.dueDate, new Date(2026, 11, 22, 17, 30))
  assert.deepEqual(rent.dueDate, new Date(2026, 11, 25, 23, 59, 59))
})

test('commas, requests, and explicit separators work together', () => {
  const state = speak(
    'Remind me to book flights, renew passport and I also need to order groceries next task laundry',
  )
  assert.deepEqual(titles(state), [
    'book flights',
    'renew passport',
    'order groceries',
    'laundry',
  ])
})

test('keep lists, dependent actions, and literal command words', () => {
  for (const text of [
    'buy eggs, milk and water',
    'wash and then fold laundry',
    'buy apples and then wash them',
    'check if this actually works',
    'cancel that appointment',
    'tell Sam to make it home',
  ])
    assert.deepEqual(titles(speak(text)), [text])
  const state = speak('clean the kitchen every Monday and Friday at nine am')
  assert.deepEqual(titles(state), ['clean the kitchen'])
  assert.deepEqual(
    parse(state.segments[0]).repeat.value.frequencyMetadata.days,
    ['Monday', 'Friday'],
  )
})

test('corrections apply one field at a time across pauses and keep card overrides', () => {
  const original = speak('call Mom tomorrow at 3 pm priority one label home')
  const card = original.segments[0]
  card.overrides = { points: 8 }
  const changed = speak('Actually, make that Friday instead', original)
  assert.deepEqual(
    parse(changed.segments[0]).dueDate,
    new Date(2026, 11, 25, 15),
  )
  const final = speak('make it at four pm actually priority two', changed)
  assert.deepEqual(titles(final), ['call Mom'])
  assert.equal(final.segments[0].id, card.id)
  assert.deepEqual(final.segments[0].overrides, { points: 8 })
  const task = parse(final.segments[0])
  assert.deepEqual(task.dueDate, new Date(2026, 11, 25, 16))
  assert.equal(task.priority, 2)
  assert.deepEqual(task.labels, [labels[0]])
  assert.equal(parse(card).priority, 1)
})

test('scratch that removes only the latest task, even mid-sentence or repeated', () => {
  const state = speak(
    'buy milk next task walk dog scratch that book a haircut also laundry',
  )
  assert.deepEqual(titles(state), ['buy milk', 'book a haircut', 'laundry'])
  const changed = speak('scratch that, scratch that, call Dad', state)
  assert.deepEqual(titles(changed), ['buy milk', 'call Dad'])
  assert.deepEqual(titles(speak('remove that', changed)), ['buy milk'])
  assert.deepEqual(speak('never mind').segments, [])
})

test('follow-up details attach to the last card without creating empty tasks', () => {
  let state = speak('buy milk and then call Mom tomorrow, actually Friday')
  state = speak('at five pm', state)
  state = speak(
    'assign that to Sarah and tag Home Office worth five points',
    state,
  )
  assert.deepEqual(titles(state), ['buy milk', 'call Mom'])
  const task = parse(state.segments[1])
  assert.deepEqual(task.dueDate, new Date(2026, 11, 25, 17))
  assert.deepEqual(task.assignees, [members[0]])
  assert.deepEqual(task.labels, [labels[1]])
  assert.equal(task.points, 5)
})

test('preserve ambiguous names, match full names and protect label contents', () => {
  for (const name of ['Alex', 'Someone']) {
    const [card] = speak('clean desk assign to ' + name).segments
    assert.deepEqual(parse(card).assignees, [])
    assert.ok(card.text.endsWith(name))
  }
  const [card] = speak(
    'clean desk assign to Alex Jones tag Buy and Sell',
  ).segments
  const task = parse(card)
  assert.equal(task.title, 'clean desk')
  assert.deepEqual(task.assignees, [members[2]])
  assert.deepEqual(task.labels, [labels[2]])
  assert.deepEqual(
    parse(speak('clean desk for anyone').segments[0]).isAnyone,
    true,
  )
})

test('a held mic joins recognition chunks but explicit boundaries and fresh holds start new cards', () => {
  const first = speak('send the', undefined, true)
  const rest = speak('report next task buy bread', first, true)
  const last = speak('next task call Mom', rest, true)
  assert.deepEqual(titles(last), ['send the report', 'buy bread', 'call Mom'])
  assert.deepEqual(
    titles(speak('call Dad', { segments: last.segments }, true)),
    ['send the report', 'buy bread', 'call Mom', 'call Dad'],
  )
  assert.deepEqual(titles(speak('send the report', speak('buy bread'))), [
    'buy bread',
    'send the report',
  ])
})
