import assert from 'node:assert/strict'
import test from 'node:test'

import { getAssistantWaitStatus } from '../src/views/Assistant/assistantProgress.js'

const at = ms => getAssistantWaitStatus(1000, 1000 + ms)

test('keeps short waits quiet before showing elapsed time', () => {
  assert.deepEqual(at(3999), { phase: 'working', elapsed: null })
  assert.deepEqual(at(4000), { phase: 'working', elapsed: '0:04' })
})

test('updates the wait message without inventing intermediate processing stages', () => {
  assert.deepEqual(at(8000), { phase: 'stillWorking', elapsed: '0:08' })
  assert.deepEqual(at(24999), { phase: 'stillWorking', elapsed: '0:24' })
  assert.deepEqual(at(25000), { phase: 'longWait', elapsed: '0:25' })
  assert.deepEqual(at(65000), { phase: 'longWait', elapsed: '1:05' })
})
