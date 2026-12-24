import moment from 'moment'

import { nextOccurrence } from './RepeatPattern.js'
import { dueDateFields } from './TaskDraft.js'

// The to-dos someone types during onboarding, once Quick Add has read them.

// English only, because so is the parser. Each has to read cleanly: this is
// where people learn what they can type.
export const TYPED_EXAMPLES = [
  'Call the dentist tomorrow at 10am',
  'Pay rent on the 1st of every month',
  'Water the plants every Sunday',
]

// A day without a time is saved as the end of that day.
const DATE_ONLY_TIME = '23:59'

export const hasOwnTime = task =>
  Boolean(task.nextDueDate) &&
  moment(task.nextDueDate).format('HH:mm') !== DATE_ONLY_TIME

/**
 * Gives a task with a day but no time the hour picked for reminders. If that
 * has already passed, a repeating task starts with its next turn, and a task
 * for today keeps the end of the day.
 */
export const withReminderHour = (task, hour, now = new Date()) => {
  if (!task.nextDueDate || hasOwnTime(task)) return task
  let due = moment(task.nextDueDate).startOf('day').hour(hour)
  if (!due.isAfter(now)) {
    if (task.frequencyType === 'once') return task
    due = moment(nextOccurrence(task, due)).startOf('day').hour(hour)
  }
  const fields = dueDateFields(task, due.toDate())
  return { ...task, ...fields, dueDate: fields.nextDueDate }
}
