import { sanitizeRemindersForPlan } from './entitlements.js'

const UNIT_MINUTES = { m: 1, h: 60, d: 24 * 60 }

export const hasAdaptiveReminder = task =>
  task.frequencyType === 'adaptive' &&
  task.notification !== false &&
  task.notificationMetadata?.adaptiveReminder === true

export const hasReminders = task =>
  hasAdaptiveReminder(task) || task.notificationMetadata?.templates?.length > 0

// Fixed offsets and the server's learned reminder are independent. Keep the
// routing and any other settings the reminder editor doesn't own.
export const reminderFields = (task, templates, adaptiveReminder) => {
  const metadata = task.notificationMetadata
  const adaptive =
    task.frequencyType === 'adaptive' && adaptiveReminder === true
  const notificationMetadata = { ...metadata, templates }
  if (adaptive || metadata?.adaptiveReminder) {
    notificationMetadata.adaptiveReminder = adaptive
  }
  return {
    notification: adaptive || templates.length > 0,
    notificationMetadata,
  }
}

export const remindersForPlan = (task, isPlus) =>
  reminderFields(
    task,
    sanitizeRemindersForPlan(task.notificationMetadata?.templates, isPlus),
    isPlus && hasAdaptiveReminder(task),
  )

/** How far from the due date a reminder is: negative is before it. */
export const reminderMinutes = ({ unit, value }) =>
  Number(value) * (UNIT_MINUTES[unit] ?? 0)

/** When a reminder arrives. Counts in plain hours, as sending it does. */
export const reminderDate = (reminder, dueDate) =>
  new Date(new Date(dueDate).getTime() + reminderMinutes(reminder) * 60 * 1000)

export const isSameReminder = (a, b) =>
  reminderMinutes(a) === reminderMinutes(b)

/** In the order they arrive, with none arriving twice. */
export const tidyReminders = reminders =>
  reminders
    .filter(
      (reminder, index) =>
        reminders.findIndex(other => isSameReminder(other, reminder)) === index,
    )
    .sort((a, b) => reminderMinutes(a) - reminderMinutes(b))
