import assert from 'node:assert/strict'
import test from 'node:test'

import {
  clearPendingRoutine,
  getPendingRoutinePath,
  setPendingRoutine,
} from '../src/utils/PendingRoutine.js'

const store = new Map()
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key),
}

const DAY = 24 * 60 * 60 * 1000

test.beforeEach(() => store.clear())

test('a catalog routine survives until it expires', () => {
  setPendingRoutine(new URLSearchParams({ routine: 'bin-night' }), 1000)
  assert.equal(
    getPendingRoutinePath(1000 + DAY - 1),
    '/templates?routine=bin-night',
  )
  assert.equal(getPendingRoutinePath(1000 + DAY), null)
  clearPendingRoutine()
  assert.equal(getPendingRoutinePath(1000), null)
})

test('unknown IDs are never stored and replace an older choice', () => {
  for (const id of ['nope', '', '__proto__', '../settings']) {
    setPendingRoutine(new URLSearchParams({ routine: 'bin-night' }))
    setPendingRoutine(new URLSearchParams({ routine: id }), 1000)
    assert.equal(JSON.parse(store.get('pending_routine')).id, '')
    assert.equal(getPendingRoutinePath(1000), '/templates?routine=')
    assert.equal(getPendingRoutinePath(1000 + DAY), null)
  }
})

test('tampered or unreadable storage is ignored', () => {
  for (const value of [
    'not json',
    'null',
    '{"id":"nope","savedAt":9e15}',
    '{"id":"bin-night"}',
  ]) {
    store.set('pending_routine', value)
    assert.equal(getPendingRoutinePath(), null, value)
  }
})

test('restores the project as a single query parameter', () => {
  setPendingRoutine(
    new URLSearchParams({ routine: 'bin-night', project: '42&from=other' }),
  )
  assert.equal(
    getPendingRoutinePath(),
    '/templates?routine=bin-night&project=42%26from%3Dother',
  )
})
