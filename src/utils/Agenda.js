import { applyFilter } from './FilterEngine.js'
import { activeDueDate } from './TaskDates.js'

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
 * The user's own tasks left over from earlier days, then what is due on each of
 * the next `days` calendar days. A task due earlier today stays under today, so
 * it doesn't disappear the minute it is late. Days with nothing due are left out.
 */
export const buildAgenda = (chores, { days, now = new Date(), userId }) => {
  const due = applyFilter(chores, ACTIONABLE, { userId })
    .filter(chore => activeDueDate(chore))
    .sort((a, b) => new Date(activeDueDate(a)) - new Date(activeDueDate(b)))

  const today = startOfDay(now)
  return {
    overdue: due.filter(chore => new Date(activeDueDate(chore)) < today),
    days: Array.from({ length: days }, (_, offset) => {
      const date = startOfDay(now, offset)
      const end = startOfDay(now, offset + 1)
      return {
        chores: due.filter(chore => {
          const dueDate = new Date(activeDueDate(chore))
          return dueDate >= date && dueDate < end
        }),
        date,
        offset,
      }
    }).filter(day => day.chores.length > 0),
  }
}
