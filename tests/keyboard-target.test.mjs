import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isTextField } from '../src/utils/keyboardTarget.js'

test('text inputs and text edited in place keep their editing keys', () => {
  assert.equal(isTextField({ tagName: 'TEXTAREA' }), true)
  assert.equal(isTextField({ tagName: 'INPUT', type: 'search' }), true)
  assert.equal(isTextField({ isContentEditable: true, tagName: 'H3' }), true)
})

test('controls without text leave shortcuts to the page', () => {
  assert.equal(isTextField(null), false)
  assert.equal(isTextField({ tagName: 'BODY' }), false)
  assert.equal(isTextField({ tagName: 'BUTTON' }), false)
  assert.equal(isTextField({ tagName: 'INPUT', type: 'checkbox' }), false)
})
