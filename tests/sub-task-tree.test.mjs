import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  addSubTask,
  flattenSubTasks,
  moveSubTask,
  nestSubTask,
  removeSubTask,
  restoreSubTasks,
  shiftSubTask,
  toggleSubTask,
  unnestSubTask,
} from '../src/utils/SubTaskTree.js'

const step = (id, orderId, parentId = null) => ({
  completedAt: null,
  id,
  name: `step ${id}`,
  orderId,
  parentId,
})
// 1, 2 > (3, 4), 5
const steps = [step(1, 0), step(2, 1), step(3, 0, 2), step(4, 1, 2), step(5, 2)]
const outline = list =>
  flattenSubTasks(list).map(({ depth, item }) => [item.id, depth])
const find = (list, id) => list.find(item => item.id === id)

test('reads in order, children under their parent', () => {
  assert.deepEqual(outline(steps), [
    [1, 0],
    [2, 0],
    [3, 1],
    [4, 1],
    [5, 0],
  ])
  assert.equal(outline(addSubTask(steps, 'new')).at(-1)[0], -1)
})

test('adds a child after its siblings, including under a draft parent', () => {
  const nested = addSubTask(steps, 'child', 2)
  assert.deepEqual(outline(nested).slice(-3), [
    [4, 1],
    [-1, 1],
    [5, 0],
  ])
  assert.deepEqual(outline(addSubTask(nested, 'grandchild', -1)).slice(-3), [
    [-1, 1],
    [-2, 2],
    [5, 0],
  ])
})

test('nesting and moving out are visible to the server', () => {
  const nested = nestSubTask(steps, 5)
  assert.deepEqual(outline(nested).at(-1), [5, 1])
  // Its order was already 2, the place it takes under step 2.
  assert.notEqual(find(nested, 5).orderId, find(steps, 5).orderId)

  const out = unnestSubTask(steps, 4)
  assert.deepEqual(outline(out).slice(-2), [
    [4, 0],
    [5, 0],
  ])
  assert.notEqual(find(out, 4).orderId, find(steps, 4).orderId)
  assert.equal(nestSubTask(steps, 1), steps)
  assert.equal(unnestSubTask(steps, 1), steps)
})

test('moving takes the level of the place it lands', () => {
  assert.deepEqual(
    outline(moveSubTask(steps, 1, 5)).map(([id]) => id),
    [2, 3, 4, 5, 1],
  )
  assert.deepEqual(outline(moveSubTask(steps, 1, 3)), [
    [2, 0],
    [3, 1],
    [1, 1],
    [4, 1],
    [5, 0],
  ])
  // A step cannot end up inside itself.
  assert.equal(moveSubTask(steps, 2, 3), steps)
  assert.deepEqual(
    outline(shiftSubTask(steps, 5, -1)).map(([id]) => id),
    [1, 5, 2, 3, 4],
  )
  assert.equal(shiftSubTask(steps, 1, -1), steps)
})

test('a removed step comes back with what was under it', () => {
  const removed = removeSubTask(steps, 2)
  assert.deepEqual(outline(removed), [
    [1, 0],
    [5, 0],
  ])
  const restored = restoreSubTasks(removed, steps)
  assert.deepEqual(
    flattenSubTasks(restored).map(({ depth, item }) => [item.name, depth]),
    flattenSubTasks(steps).map(({ depth, item }) => [item.name, depth]),
  )
  assert.ok(restored.slice(2).every(item => item.id < 0))
})

test('ticking a step ticks what is under it; clearing clears only itself', () => {
  const done = toggleSubTask(steps, 2, { at: 'now', by: 9 })
  assert.deepEqual(
    done.filter(item => item.completedAt).map(item => item.id),
    [2, 3, 4],
  )
  const cleared = toggleSubTask(done, 2, { at: 'later', by: 9 })
  assert.deepEqual(
    cleared.filter(item => item.completedAt).map(item => item.id),
    [3, 4],
  )
})
