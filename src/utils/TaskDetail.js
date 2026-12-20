import {
  getNextInRotation,
  reconcileRotationOrder,
} from './AssignmentRotation.js'

// The detail screen leads with a different fact for each kind of task, so the
// kind is decided once, here, instead of by frequencyType checks in the JSX.
export const TASK_KIND = Object.freeze({
  // No schedule: "when was this last done?" is the question.
  ALWAYS: 'always',
  ONCE: 'once',
  REPEATING: 'repeating',
  // Becomes due when a Thing reaches a state, not on a date.
  TRIGGER: 'trigger',
})

export const getTaskKind = chore => {
  switch (chore?.frequencyType) {
    case 'always':
      return TASK_KIND.ALWAYS
    case 'trigger':
      return TASK_KIND.TRIGGER
    case undefined:
    case null:
    case '':
    case 'once':
    case 'no_repeat':
      return TASK_KIND.ONCE
    default:
      return TASK_KIND.REPEATING
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
const MIN_COMPLETIONS_FOR_PACE = 3

// Average whole days between completions, or null when there is too little
// history (or the task is done too often) for a day count to mean anything.
export const getUsualPaceDays = entries => {
  const times = (entries || [])
    .filter(entry => Number(entry.status) === 1 && entry.performedAt)
    .map(entry => new Date(entry.performedAt).getTime())
    .sort((a, b) => a - b)
  if (times.length < MIN_COMPLETIONS_FOR_PACE) return null
  const days =
    (times[times.length - 1] - times[0]) / (times.length - 1) / DAY_MS
  return days >= 0.75 ? Math.round(days) : null
}

// The newest actual completion; skips and rejections don't count.
export const getLastCompletion = entries =>
  (entries || []).reduce(
    (latest, entry) =>
      Number(entry.status) === 1 &&
      entry.performedAt &&
      (!latest || new Date(entry.performedAt) > new Date(latest.performedAt))
        ? entry
        : latest,
    null,
  )

export const getNextAssigneeId = chore => {
  if (
    getTaskKind(chore) === TASK_KIND.ONCE ||
    chore?.assignStrategy !== 'round_robin' ||
    !chore.assignedTo ||
    !(chore.assignees?.length > 1)
  ) {
    return null
  }
  const order = reconcileRotationOrder(
    chore.assignmentRotation?.order,
    chore.assignees,
  )
  return getNextInRotation(order, chore.assignedTo)
}

// Newest first, without the "timer started" bookkeeping rows.
export const getRecentActivity = (entries, limit = 3) =>
  (entries || [])
    .filter(entry => Number(entry.status) !== 0)
    .sort(
      (a, b) =>
        new Date(b.performedAt || b.updatedAt) -
        new Date(a.performedAt || a.updatedAt),
    )
    .slice(0, limit)

export const countSubTasks = (subTasks = []) => ({
  done: subTasks.filter(task => task.completedAt).length,
  total: subTasks.length,
})
