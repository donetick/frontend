import assert from 'node:assert/strict'
import test from 'node:test'

import {
  classifyPull,
  isRefreshableRoute,
  PULL_THRESHOLD,
  pullDistance,
} from '../src/utils/pullToRefresh.js'

test('data screens refresh, forms and signed-out screens do not', () => {
  for (const path of [
    '/',
    '/home',
    '/today',
    '/upcoming',
    '/chores',
    '/my/chores',
    '/chores/12',
    '/chores/12/history',
    '/projects/',
    '/labels/3',
    '/things',
  ])
    assert.equal(isRefreshableRoute(path), true, path)
  for (const path of [
    '/chores/create',
    '/chores/12/edit',
    '/settings/profile',
    '/login',
    '/onboarding',
    '/circle/join',
  ])
    assert.equal(isRefreshableRoute(path), false, path)
})

test('only a prompt, mostly downward drag becomes a pull', () => {
  assert.equal(classifyPull({ dx: 2, dy: 12, elapsed: 60 }), 'pull')
  assert.equal(classifyPull({ dx: 0, dy: 3, elapsed: 20 }), 'wait')
  assert.equal(classifyPull({ dx: 14, dy: 10, elapsed: 60 }), 'ignore')
  assert.equal(classifyPull({ dx: 0, dy: -5, elapsed: 60 }), 'ignore')
  assert.equal(classifyPull({ dx: 0, dy: 12, elapsed: 400 }), 'ignore')
})

test('resistance grows but a comfortable pull still arms', () => {
  assert.equal(pullDistance(-10), 0)
  assert.ok(pullDistance(60) < PULL_THRESHOLD)
  assert.ok(pullDistance(140) >= PULL_THRESHOLD)
  assert.ok(pullDistance(5000) <= 120)
})
