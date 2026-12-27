import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import i18next from 'i18next'

import { describeCompletion } from '../src/views/ChoreEdit/detail/describeCompletion.js'

const chores = JSON.parse(
  readFileSync(new URL('../src/i18n/locales/en/chores.json', import.meta.url)),
)
const i18n = i18next.createInstance()
await i18n.init({
  defaultNS: 'chores',
  lng: 'en',
  resources: { en: { chores } },
})
const describe = task => describeCompletion(task, i18n.t)

test('says what a task is worth and whether it needs approval', () => {
  assert.equal(describe({ points: 5 }), 'Worth 5 points')
  assert.equal(
    describe({ points: 1, requireApproval: true }),
    "Worth 1 point, once it's approved",
  )
  assert.equal(
    describe({ points: null, requireApproval: true }),
    "Counts as done once it's approved",
  )
})

test('says nothing when neither is set', () => {
  assert.equal(describe({ points: 0, requireApproval: false }), null)
})
