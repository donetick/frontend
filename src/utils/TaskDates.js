// Someone this task needs is away. It has no reminders and is not late, though
// its due date stays where it was. Always read lateness and "due today" through
// `activeDueDate` or `isOverdue`, never from `nextDueDate` directly.
export const isOnHold = chore => Boolean(chore?.onHold)

/** Attention date only. Recurrence, deadlines and history always use nextDueDate. */
export const activeDueDate = chore =>
  isOnHold(chore) ? null : (chore?.plannedFor ?? chore?.nextDueDate ?? null)

// A due date in the past is overdue, regardless of assignee or task status.
// Callers add scope/status conditions when they need actionable overdue work.
export const isOverdue = (chore, now = new Date()) => {
  const due = activeDueDate(chore)
  return Boolean(due && new Date(due) < now)
}

export const countOverdue = (chores, now = new Date()) =>
  chores.filter(chore => isOverdue(chore, now)).length
