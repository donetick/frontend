import { nextSubTaskId } from './TaskDraft.js'

// A task's steps come as a flat list, each naming its parent. These read and
// change that list without touching the one they are given.

const parentOf = item => item.parentId ?? null

const childrenOf = (subTasks, parentId) =>
  subTasks
    .filter(item => parentOf(item) === parentId)
    .sort((a, b) => a.orderId - b.orderId)

const nextOrder = siblings =>
  Math.max(-1, ...siblings.map(item => item.orderId)) + 1

/** Every step in reading order, with how deep it sits. */
export const flattenSubTasks = (subTasks = []) => {
  const rows = []
  const visit = (parentId, depth) =>
    childrenOf(subTasks, parentId).forEach((item, index) => {
      rows.push({ canNest: index > 0, depth, item })
      visit(item.id, depth + 1)
    })
  visit(null, 0)
  return rows
}

const withDescendants = (subTasks, id) => {
  const ids = new Set([id])
  flattenSubTasks(subTasks).forEach(({ item }) => {
    if (ids.has(item.parentId)) ids.add(item.id)
  })
  return ids
}

// Puts a step among the children of `parentId`, at `index`.
const place = (subTasks, id, parentId, index) => {
  const moved = subTasks.find(item => item.id === id)
  const siblings = childrenOf(subTasks, parentId).filter(item => item.id !== id)
  siblings.splice(index, 0, moved)
  // The server overlooks a new parent unless the order changes with it.
  const start =
    parentOf(moved) !== parentId && siblings.indexOf(moved) === moved.orderId
      ? 1
      : 0
  const order = new Map(siblings.map((item, i) => [item.id, i + start]))
  return subTasks.map(item =>
    order.has(item.id)
      ? {
          ...item,
          orderId: order.get(item.id),
          ...(item.id === id && { parentId }),
        }
      : item,
  )
}

export const addSubTask = (subTasks, name, parentId = null) => [
  ...subTasks,
  {
    completedAt: null,
    id: nextSubTaskId(subTasks),
    name,
    orderId: nextOrder(childrenOf(subTasks, parentId)),
    parentId,
  },
]

export const renameSubTask = (subTasks, id, name) =>
  subTasks.map(item => (item.id === id ? { ...item, name } : item))

/** Removes a step along with everything nested under it. */
export const removeSubTask = (subTasks, id) => {
  const removed = withDescendants(subTasks, id)
  return subTasks.filter(item => !removed.has(item.id))
}

/**
 * Puts removed steps back into the list as it is now. The server has already
 * dropped them, so they go in as new ones.
 */
export const restoreSubTasks = (subTasks, before) => {
  const present = new Set(subTasks.map(item => item.id))
  const missing = before.filter(item => !present.has(item.id))
  const ids = new Map()
  let nextId = nextSubTaskId([...subTasks, ...before])
  missing.forEach(item => ids.set(item.id, nextId--))
  return [
    ...subTasks,
    ...missing.map(item => ({
      ...item,
      id: ids.get(item.id),
      parentId: ids.get(item.parentId) ?? parentOf(item),
    })),
  ]
}

/** Nests a step under the one before it. */
export const nestSubTask = (subTasks, id) => {
  const step = subTasks.find(item => item.id === id)
  if (!step) return subTasks
  const siblings = childrenOf(subTasks, parentOf(step))
  const parent = siblings[siblings.indexOf(step) - 1]
  if (!parent) return subTasks
  return place(subTasks, id, parent.id, childrenOf(subTasks, parent.id).length)
}

/** Moves a nested step out, to right after its parent. */
export const unnestSubTask = (subTasks, id) => {
  const step = subTasks.find(item => item.id === id)
  const parent = step && subTasks.find(item => item.id === step.parentId)
  if (!parent) return subTasks
  const siblings = childrenOf(subTasks, parentOf(parent))
  return place(subTasks, id, parentOf(parent), siblings.indexOf(parent) + 1)
}

/** Drops a step where another one is, taking that one's level. */
export const moveSubTask = (subTasks, id, overId) => {
  if (id === overId || withDescendants(subTasks, id).has(overId)) {
    return subTasks
  }
  const rows = flattenSubTasks(subTasks).map(({ item }) => item)
  const from = rows.findIndex(item => item.id === id)
  const to = rows.findIndex(item => item.id === overId)
  if (from < 0 || to < 0) return subTasks
  const parentId = parentOf(rows[to])
  const index = childrenOf(subTasks, parentId)
    .filter(item => item.id !== id)
    .indexOf(rows[to])
  return place(subTasks, id, parentId, from < to ? index + 1 : index)
}

/** Swaps a step with its neighbour on the same level. */
export const shiftSubTask = (subTasks, id, offset) => {
  const step = subTasks.find(item => item.id === id)
  if (!step) return subTasks
  const siblings = childrenOf(subTasks, parentOf(step))
  const neighbour = siblings[siblings.indexOf(step) + offset]
  return neighbour ? moveSubTask(subTasks, id, neighbour.id) : subTasks
}

/** Ticks or clears a step. Ticking one also ticks what is nested under it. */
export const toggleSubTask = (subTasks, id, { at, by }) => {
  const step = subTasks.find(item => item.id === id)
  if (!step) return subTasks
  if (step.completedAt) {
    return subTasks.map(item =>
      item.id === id ? { ...item, completedAt: null, completedBy: null } : item,
    )
  }
  const ids = withDescendants(subTasks, id)
  return subTasks.map(item =>
    ids.has(item.id) && !item.completedAt
      ? { ...item, completedAt: at, completedBy: by }
      : item,
  )
}
