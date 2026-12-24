import assert from 'node:assert/strict'
import test from 'node:test'

import { readSwipe } from '../src/utils/screenSwipe.js'

test('dragging far enough turns the screen, whatever the speed', () => {
  assert.equal(readSwipe({ dx: -60, elapsed: 2000 }), 'forward')
  assert.equal(readSwipe({ dx: 60, elapsed: 2000 }), 'back')
})

test('a short drag only counts as a flick', () => {
  assert.equal(readSwipe({ dx: -30, elapsed: 60 }), 'forward')
  assert.equal(readSwipe({ dx: -30, elapsed: 600 }), null)
  assert.equal(readSwipe({ dx: -8, elapsed: 5 }), null)
  assert.equal(readSwipe({ dx: 0, elapsed: 0 }), null)
})

test('right-to-left languages mirror it', () => {
  assert.equal(readSwipe({ dx: 60, elapsed: 200, isRtl: true }), 'forward')
  assert.equal(readSwipe({ dx: -60, elapsed: 200, isRtl: true }), 'back')
})
