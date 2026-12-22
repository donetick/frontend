import { applyFilter } from './FilterEngine.js'
import { isOverdue } from './TaskDates.js'

// Work the user could pick up: theirs or nobody's, and not already handed in
// for approval.
const ACTIONABLE = {
  conditions: [
    { type: 'assignee', operator: 'is', value: 'available_for_me' },
    { type: 'status', operator: 'isNot', value: 3 },
  ],
  operator: 'AND',
}

const startOfDay = (date, offset = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset)

/**
 * The user's own overdue tasks, then what is still due on each of the next
 * `days` calendar days, today included. Days with nothing due are left out.
 */
export const buildAgenda = (chores, { days, now = new Date(), userId }) => {
  const due = applyFilter(chores, ACTIONABLE, { userId })
    .filter(chore => chore.nextDueDate)
    .sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate))

  const upcoming = due.filter(chore => !isOverdue(chore, now))
  return {
    overdue: due.filter(chore => isOverdue(chore, now)),
    days: Array.from({ length: days }, (_, offset) => {
      const date = startOfDay(now, offset)
      const end = startOfDay(now, offset + 1)
      return {
        chores: upcoming.filter(chore => {
          const dueDate = new Date(chore.nextDueDate)
          return dueDate >= date && dueDate < end
        }),
        date,
        offset,
      }
    }).filter(day => day.chores.length > 0),
  }
}
