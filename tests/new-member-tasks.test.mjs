import assert from 'node:assert/strict'
import { test } from 'node:test'

import { canGiveTaskToNewMember } from '../src/utils/ChoreAccess.js'
import { memberSummary } from '../src/utils/CircleMembers.js'

const profile = { id: 7, circleID: 1 }
const projects = [
  { id: 2, visibility: 'circle' },
  { id: 3, visibility: 'members' },
  { id: 4, isPrivate: true },
]
const eligible = fields =>
  canGiveTaskToNewMember(
    {
      isActive: true,
      circleId: 1,
      createdBy: 7,
      status: 0,
      assignedTo: 7,
      assignees: [{ userId: 7 }],
      ...fields,
    },
    profile,
    projects,
  )

test('approval offers my tasks and unassigned work I created', () => {
  assert.ok(eligible({}))
  assert.ok(eligible({ projectId: 2, assignedTo: null, assignees: [] }))
})

test('approval leaves private, shared, busy and unrelated tasks alone', () => {
  for (const fields of [
    { isActive: false },
    { isPrivate: true },
    { circleId: 2 },
    { createdBy: 9 },
    { assignedTo: 9 },
    { assignees: [{ userId: 7 }, { userId: 9 }] },
    { status: 1 },
    { status: 3 },
    { _pendingUpdate: true },
    { _pendingCreate: true },
    { projectId: 3 },
    { projectId: 4 },
    { projectId: 99 },
  ])
    assert.equal(eligible(fields), false, JSON.stringify(fields))
})

test('join requests are counted separately from approved and legacy members', () => {
  const data = {
    res: [
      { userId: 1, isActive: true },
      { userId: 2, isActive: false },
      { userId: 3 },
    ],
  }
  const summary = memberSummary(data)
  assert.deepEqual(
    summary.res.map(member => member.userId),
    [1, 3],
  )
  assert.equal(summary.pendingCount, 1)
  assert.equal(data.res.length, 3)
})
