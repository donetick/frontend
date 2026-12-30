import { sanitizeRemindersForPlan } from './entitlements.js'
import { hasReminders } from './Reminders.js'

export const DEFAULT_REMINDERS_KEY = 'defaultNotificationTemplate'

// A signed offset from the due date plus 'm' | 'h' | 'd': negative is before,
// positive is after, zero is when it is due.
export const ON_DUE = { unit: 'm', value: 0 }

const UNIT_ALIASES = {
  minute: 'm',
  minutes: 'm',
  hour: 'h',
  hours: 'h',
  day: 'd',
  days: 'd',
}

// Earlier builds stored {value: 1, unit: 'days', type: 'before'}. Nothing reads
// `type`, and the scheduler's unit switch falls through on 'days', so those
// entries fired at the due time (or collided on id) instead of offsetting.
export const normalizeReminder = template => {
  const unit = UNIT_ALIASES[template.unit] || template.unit
  const value = Number(template.value) || 0
  if (!template.type) return { value, unit }
  if (template.type === 'ondue') return { value: 0, unit }
  return {
    value: template.type === 'before' ? -Math.abs(value) : Math.abs(value),
    unit,
  }
}

/**
 * The reminders a task with a due date starts with: the ones saved on this
 * device, or one for when it is due. A saved empty list means none.
 */
export const getDefaultReminders = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(DEFAULT_REMINDERS_KEY))
    if (Array.isArray(saved)) return saved.map(normalizeReminder)
  } catch {
    // Unreadable, so as good as never saved.
  }
  return [ON_DUE]
}

/**
 * Adds the default reminders to a change that gives a task its first due date.
 * A task that already had a date keeps what it has, even if that is nothing.
 */
export const withDefaultReminders = (
  task,
  fields,
  { defaults = getDefaultReminders(), isPlus },
) => {
  if (task.nextDueDate || !fields.nextDueDate) return fields
  if (hasReminders(task)) return fields
  const templates = sanitizeRemindersForPlan(defaults, isPlus)
  if (templates.length === 0) return fields
  return {
    ...fields,
    notification: true,
    notificationMetadata: { ...task.notificationMetadata, templates },
  }
}
