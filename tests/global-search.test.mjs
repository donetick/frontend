import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  createSearchIndex,
  searchDescription,
} from '../src/search/searchRanking.js'
import {
  readRecents,
  searchScope,
  writeRecents,
} from '../src/search/searchRecents.js'

const tasks = Array.from({ length: 12 }, (_, id) => ({
  id,
  provider: 'tasks',
  title: 'Chore ' + id,
  subtitle: 'Kitchen · Sam',
  keywords: 'Sam Kitchen',
}))
const project = { provider: 'projects', title: 'Kitchen' }
const member = { provider: 'people', title: 'Sam' }
const note = {
  provider: 'history',
  title: 'Chore 0',
  body:
    'Restocked the shelves after cleaning. '.repeat(8) +
    'Buy baking soda again soon.',
}
const search = createSearchIndex([...tasks, project, member, note])

test('an exact person or project outranks all metadata hits without a seven-item cutoff', () => {
  for (const target of [project, member]) {
    const result = search(target.title.toUpperCase())
    assert.equal(result.top, target)
    assert.equal(result.count, 13)
    assert.equal(result.matches.length, 12)
    assert.equal(result.canFilterTasks, false)
  }
})

test('title searches do not duplicate notes and body searches include the matching excerpt', () => {
  const result = search('Chore 0')
  assert.equal(result.top, tasks[0])
  assert.equal(result.canFilterTasks, true)
  assert.equal(result.matches.includes(note), false)
  assert.deepEqual(search('baking soda').matches, [note])
  assert.match(searchDescription(note, 'Baking soda'), /^….*baking soda/)
})

test('literal matches suppress unrelated fuzzy hits, with typo tolerance as fallback', () => {
  const find = createSearchIndex([
    project,
    { provider: 'settings', title: 'Things', body: 'Devices and switches' },
  ])
  assert.equal(find('kitchen').count, 1)
  assert.deepEqual(find('kithen').matches, [project])
  assert.equal(find('zzxxx').count, 0)
})

test('recents are scoped by server, user, circle and impersonation and discard legacy snapshots', t => {
  const storage = new Map([
    ['donetick.globalSearch.recents', '[{"title":"Old project"}]'],
  ])
  const original = globalThis.localStorage
  t.after(() => {
    if (original) globalThis.localStorage = original
    else delete globalThis.localStorage
  })
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  const profile = { id: 1, circleID: 2 }
  const scope = searchScope('a', profile)
  assert.deepEqual(readRecents(scope), [])
  assert.equal(storage.size, 0)
  writeRecents(scope, ['task:1'])
  assert.deepEqual(readRecents(scope), ['task:1'])
  for (const other of [
    searchScope('b', profile),
    searchScope('a', { ...profile, id: 3 }),
    searchScope('a', { ...profile, circleID: 4 }),
    searchScope('a', profile, 5),
    searchScope('a', null),
  ])
    assert.deepEqual(readRecents(other), [])
  writeRecents(scope, [])
  assert.equal(storage.size, 0)
})
