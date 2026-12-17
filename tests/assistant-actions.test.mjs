import assert from 'node:assert/strict'
import test from 'node:test'

import {
  applyActionBatches,
  APPROVAL_MODE,
  autoApprovalIds,
  loadApprovalMode,
  pendingDependents,
  pendingPrerequisites,
  saveApprovalMode,
  withDependencies,
} from '../src/views/Assistant/assistantActions.js'

const action = (id, fields) => ({ id, status: 'proposed', ...fields })

const storage = (entries = []) => {
  const values = new Map(entries)
  return {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
  }
}

test('defaults to review and migrates the old trusted preference without enabling auto-approval', () => {
  assert.equal(loadApprovalMode(storage()), APPROVAL_MODE.REVIEW)
  const saved = storage([['assistantTrusted', 'true']])
  assert.equal(loadApprovalMode(saved), APPROVAL_MODE.TRUSTED)
  saveApprovalMode(saved, APPROVAL_MODE.AUTO)
  assert.equal(loadApprovalMode(saved), APPROVAL_MODE.AUTO)
  saveApprovalMode(saved, APPROVAL_MODE.REVIEW)
  assert.equal(loadApprovalMode(saved), APPROVAL_MODE.REVIEW)
})

test('only auto-approve selects proposals regardless of risk, without repeating settled or failed actions', () => {
  const actions = [
    action('p1', { status: 'applied' }),
    action('p2', { risk: 'high' }),
    action('p3', { risk: 'low' }),
    action('p4', { status: 'failed' }),
    action('p5', { status: 'dismissed' }),
    action('p6', { status: 'undone' }),
  ]
  assert.deepEqual(autoApprovalIds(APPROVAL_MODE.REVIEW, actions), [])
  assert.deepEqual(autoApprovalIds(APPROVAL_MODE.TRUSTED, actions), [])
  assert.deepEqual(autoApprovalIds(APPROVAL_MODE.AUTO, actions), ['p2', 'p3'])
})

test('includes shared prerequisites once and preserves proposal order', () => {
  const actions = [
    action('p1', { status: 'applied' }),
    action('p2', { dependsOn: ['p1'] }),
    action('p3', { dependsOn: ['p2'] }),
    action('p4', { dependsOn: ['p2', 'p3'] }),
  ]
  assert.deepEqual(withDependencies(actions, ['p4']), actions.slice(1))
})

test('does not apply a skipped or undone prerequisite or its dependent', () => {
  for (const status of ['dismissed', 'undone']) {
    const actions = [
      action('p1'),
      action('p2', { status }),
      action('p3', { dependsOn: ['p1', 'p2'] }),
      action('p4', { status: 'failed' }),
    ]
    assert.deepEqual(withDependencies(actions, ['p3', 'p4']), [actions[3]])
  }
})

test('carries created references across apply requests and preserves partial results', async () => {
  const oldAction = action('p0', { status: 'applied', createdId: 7 })
  const actions = Array.from({ length: 51 }, (_, i) =>
    action(`p${i + 1}`, {
      tool: 'create',
      args: { ref: i === 50 ? '$p1' : '$p0' },
    }),
  )
  const requests = []
  const results = new Map()
  await applyActionBatches(
    [oldAction, ...actions],
    actions,
    async payload => {
      requests.push(payload)
      return {
        res: {
          results: payload.actions.map(({ id }) =>
            id === 'p1'
              ? { id, ok: true, createdId: 8, undo: ['step'] }
              : { id, ok: false, error: 'Rejected' },
          ),
        },
      }
    },
    chunk => {
      for (const [id, result] of chunk) results.set(id, result)
    },
  )
  assert.deepEqual(
    requests.map(request => request.actions.length),
    [50, 1],
  )
  assert.deepEqual(requests[0].refs, { p0: 7 })
  assert.deepEqual(requests[1].refs, { p0: 7, p1: 8 })
  assert.deepEqual(requests[1].actions, [
    { id: 'p51', tool: 'create', args: { ref: '$p1' } },
  ])
  assert.deepEqual(results.get('p1').undo, ['step'])
  assert.equal(results.get('p51').ok, false)
})

test('walks pending prerequisites and dependents transitively, skipping settled ones', () => {
  const actions = [
    action('p1', { status: 'applied' }),
    action('p2', { dependsOn: ['p1'] }),
    action('p3', { dependsOn: ['p2'] }),
    action('p4', { dependsOn: ['p3'] }),
    action('p5', { status: 'dismissed', dependsOn: ['p2'] }),
    action('p6'),
  ]
  assert.deepEqual(pendingPrerequisites(actions, 'p4').sort(), ['p2', 'p3'])
  assert.deepEqual(pendingPrerequisites(actions, 'p6'), [])
  assert.deepEqual(pendingDependents(actions, 'p2').sort(), ['p3', 'p4'])
  assert.deepEqual(pendingDependents(actions, 'p4'), [])
})

test('tolerates dependency cycles', () => {
  const actions = [
    action('a', { dependsOn: ['b'] }),
    action('b', { dependsOn: ['a'] }),
  ]
  assert.deepEqual(pendingPrerequisites(actions, 'a'), ['b'])
  assert.deepEqual(pendingDependents(actions, 'a'), ['b'])
})
