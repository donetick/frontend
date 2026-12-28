import assert from 'node:assert/strict'
import { test } from 'node:test'

import { canAddCircleMember } from '../src/utils/entitlements.js'

test('circle capacity follows hosted limits and leaves unlimited servers alone', () => {
  assert.equal(canAddCircleMember(1, false), true)
  assert.equal(canAddCircleMember(2, false), false)
  assert.equal(canAddCircleMember(5, true), true)
  assert.equal(canAddCircleMember(6, true), false)
  assert.equal(canAddCircleMember(10, false, null), true)
  assert.equal(canAddCircleMember(2, false, { free: 3, plus: 8 }), true)
})
