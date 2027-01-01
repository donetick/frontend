import assert from 'node:assert/strict'
import test from 'node:test'

import {
  clearPendingRoutine,
  getPendingRoutine,
  routinePath,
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
  setPendingRoutine('bin-night', 1000)
  assert.equal(getPendingRoutine(1000 + DAY - 1), 'bin-night')
  assert.equal(getPendingRoutine(1000 + DAY), null)
  clearPendingRoutine()
  assert.equal(getPendingRoutine(1000), null)
})

test('unknown IDs are never stored and replace an older choice', () => {
  for (const id of ['nope', '', '__proto__', '../settings', null]) {
    setPendingRoutine('bin-night')
    setPendingRoutine(id)
    assert.equal(store.size, 0, `stored ${id}`)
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
    assert.equal(getPendingRoutine(), null, value)
  }
})

test('builds the setup path', () => {
  assert.equal(routinePath('bin-night'), '/templates?routine=bin-night')
})
