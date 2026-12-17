// A due date in the past is overdue, regardless of assignee or task status.
// Callers add scope/status conditions when they need actionable overdue work.
export const isOverdue = (chore, now = new Date()) =>
  Boolean(chore.nextDueDate && new Date(chore.nextDueDate) < now)

export const countOverdue = (chores, now = new Date()) =>
  chores.filter(chore => isOverdue(chore, now)).length
