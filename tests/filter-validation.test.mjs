import assert from 'node:assert/strict'
import test from 'node:test'

import { applyFilter, validateFilter } from '../src/utils/FilterEngine.js'

const members = [
  { id: 1, userId: 1, displayName: 'Me' },
  { id: 2, userId: 2, displayName: 'Other' },
]

const context = { userId: 1, members, labels: [], projects: [] }

test('assignee sentinel in a multi-select array is a valid filter', () => {
  // The filter builder saves assignee selections as an array, so
  // "available to me" arrives as ['available_for_me'], not as the
  // bare string. It must not be treated as a deleted user.
  const filter = {
    operator: 'AND',
    conditions: [
      { type: 'assignee', operator: 'is', value: ['available_for_me'] },
      { type: 'status', operator: 'is', value: [0] },
    ],
  }
  assert.deepEqual(validateFilter(filter, context), {
    isValid: true,
    issues: [],
  })
})

test('sentinel alongside a real member id is valid, unknown id is not', () => {
  const withMember = {
    conditions: [
      { type: 'assignee', operator: 'is', value: ['available_for_me', 2] },
    ],
  }
  assert.equal(validateFilter(withMember, context).isValid, true)

  const withUnknown = {
    conditions: [
      { type: 'assignee', operator: 'is', value: ['available_for_me', 99] },
    ],
  }
  const result = validateFilter(withUnknown, context)
  assert.equal(result.isValid, false)
  assert.match(result.issues[0], /User\(s\) no longer exist/)
})

test('available-to-me combines with other conditions using AND', () => {
  const chores = [
    { id: 1, assignedTo: null, status: 0 },
    { id: 2, assignedTo: 1, status: 0 },
    { id: 3, assignedTo: 2, status: 0 },
    { id: 4, assignedTo: null, status: 1 },
    { id: 5, assignedTo: 1, status: 1 },
  ]
  const filter = {
    operator: 'AND',
    conditions: [
      { type: 'assignee', operator: 'is', value: ['available_for_me'] },
      { type: 'status', operator: 'is', value: [0] },
    ],
  }
  assert.deepEqual(
    applyFilter(chores, filter, context).map(chore => chore.id),
    [1, 2],
  )
})
