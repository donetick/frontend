import assert from 'node:assert/strict'
import { test } from 'node:test'

import { backParent, navigateBack } from '../src/utils/BackNavigation.js'

test('direct links have an in-app parent and root pages stop there', () => {
  for (const [url, expected] of [
    ['/chores', null],
    ['/today/', null],
    ['/chores?project=7', '/projects'],
    ['/chores?filterId=home-late', '/'],
    ['/chores?filter_id=10', '/'],
    ['/chores/12/history', '/chores/12'],
    ['/chores/12/timer/', '/chores/12'],
    ['/chores/12/edit', '/chores/12'],
    ['/chores/12', '/chores'],
    ['/things/2', '/things'],
    ['/labels/1', '/labels'],
    ['/settings/profile', '/settings'],
  ]) {
    assert.equal(
      backParent(new URL(url, 'https://example.org'), false),
      expected,
      url,
    )
  }
  assert.equal(backParent({ pathname: '/settings/profile' }, true), '/chores')
})

test('Back prefers the previous app entry even on filtered lists', t => {
  const calls = []
  const navigate = (...args) => calls.push(args)
  globalThis.window = { history: { length: 5, state: { idx: 1 } } }
  t.after(() => {
    delete globalThis.window
  })
  const parent = backParent({ pathname: '/chores', search: '?filterId=42' })
  navigateBack(navigate, parent)
  window.history.state = { idx: 0, key: 'replaced' }
  navigateBack(navigate, parent)
  window.history.state = null
  navigateBack(navigate)
  assert.deepEqual(calls, [
    [-1],
    ['/', { replace: true }],
    ['/chores', { replace: true }],
  ])
})
