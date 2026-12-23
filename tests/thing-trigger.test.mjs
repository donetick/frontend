import assert from 'node:assert/strict'
import test from 'node:test'

import { isValidTrigger, startingTrigger } from '../src/utils/ThingTrigger.js'

const number = { id: 1, state: '12', type: 'number' }
const toggle = { id: 2, state: 'false', type: 'boolean' }
const text = { id: 3, state: 'running', type: 'text' }

test('a trigger starts from its Thing, with no value guessed', () => {
  assert.deepEqual(startingTrigger(number), {
    condition: 'gte',
    thingId: 1,
    triggerState: '',
  })
  assert.equal(startingTrigger(toggle).triggerState, 'true')
  assert.equal(
    startingTrigger({ ...toggle, state: 'true' }).triggerState,
    'false',
  )
  assert.equal(isValidTrigger(number, startingTrigger(number)), false)
  assert.equal(isValidTrigger(toggle, startingTrigger(toggle)), true)
  assert.equal(isValidTrigger(text, startingTrigger(text)), false)
})

test('numbers take whole values, zero and negatives included', () => {
  const at = triggerState =>
    isValidTrigger(number, { condition: 'eq', thingId: 1, triggerState })
  for (const value of ['0', 0, '-3', '30']) assert.equal(at(value), true)
  for (const value of ['', null, undefined, '1.5', 'x']) {
    assert.equal(at(value), false)
  }
})

test('a trigger is only valid for its own Thing', () => {
  const trigger = { condition: '', thingId: 2, triggerState: 'true' }
  assert.equal(isValidTrigger(toggle, trigger), true)
  assert.equal(isValidTrigger(text, trigger), false)
  assert.equal(isValidTrigger(undefined, trigger), false)
  assert.equal(isValidTrigger(toggle, null), false)
})
