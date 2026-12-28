import assert from 'node:assert/strict'
import { test } from 'node:test'

import { QueryClient } from '@tanstack/react-query'

import { patchTaskDetail } from '../src/queries/TaskDetailCache.js'

test('a row reschedule updates an already visited task before the next edit', async () => {
  const client = new QueryClient()
  const queryKey = ['chore', '8']
  const task = { id: 8, nextDueDate: '2026-12-27', attachments: [{ id: 1 }] }
  client.setQueryData(queryKey, { res: task })
  const oldRead = client
    .fetchQuery({ queryKey, queryFn: async () => ({ res: task }) })
    .catch(() => {})
  patchTaskDetail(client, 8, { nextDueDate: '2026-12-28' })
  await oldRead
  assert.deepEqual(client.getQueryData(queryKey).res, {
    ...task,
    nextDueDate: '2026-12-28',
  })
  assert.ok(client.getQueryState(queryKey).isInvalidated)
  patchTaskDetail(client, 8, { nextDueDate: null })
  assert.equal(client.getQueryData(queryKey).res.nextDueDate, null)
  patchTaskDetail(client, 9, { nextDueDate: null })
  assert.equal(client.getQueryData(['chore', '9']), undefined)
})

test('handing off a task updates the eligible people without losing rotation details', () => {
  const client = new QueryClient()
  const queryKey = ['chore', '7']
  const rotation = { interval: 2 }
  client.setQueryData(queryKey, {
    res: {
      assignedTo: 1,
      assignees: [{ userId: 1 }],
      assignmentRotation: rotation,
    },
  })
  const assignees = [{ userId: 1 }, { userId: 2 }]
  patchTaskDetail(client, 7, { assignedTo: 2, assignees })
  assert.deepEqual(client.getQueryData(queryKey).res, {
    assignedTo: 2,
    assignees,
    assignmentRotation: rotation,
  })
})
