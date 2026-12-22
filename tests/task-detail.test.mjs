import assert from 'node:assert/strict'
import test from 'node:test'

import { getUsualDelayDays } from '../src/utils/TaskDetail.js'

const done = (hoursLate, rest = {}) => ({
  dueDate: new Date(2026, 4, 12, 18).toISOString(),
  performedAt: new Date(2026, 4, 12, 18 + hoursLate).toISOString(),
  status: 1,
  ...rest,
})

test('usual delay is the median, so one outlier does not set it', () => {
  assert.equal(getUsualDelayDays([done(24), done(25), done(24 * 40)]), 1)
  assert.equal(getUsualDelayDays([done(-48), done(-47), done(-49)]), -2)
})

test('a few hours either way is on time, and never -0', () => {
  assert.ok(Object.is(getUsualDelayDays([done(-3), done(-2), done(-4)]), 0))
  assert.equal(getUsualDelayDays([done(1), done(2), done(6)]), 0)
})

test('usual delay needs three completions with a due date', () => {
  assert.equal(getUsualDelayDays(undefined), null)
  assert.equal(
    getUsualDelayDays([
      done(24),
      done(24),
      done(24, { dueDate: null }),
      done(24, { status: 2 }),
    ]),
    null,
  )
})
