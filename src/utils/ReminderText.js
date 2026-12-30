import { hasAdaptiveReminder } from './Reminders.js'

/** A reminder on its own, as in "1 hour before". */
export const describeReminderOffset = ({ unit, value }, t) => {
  const offset = Number(value)
  if (offset === 0) return t('chores:taskPage.reminders.whenDue')
  return t(
    `chores:taskPage.reminders.offset.${offset < 0 ? 'before' : 'after'}.${unit}`,
    { count: Math.abs(offset) },
  )
}

const describeReminder = ({ unit, value }, t) => {
  const offset = Number(value)
  if (offset === 0) return t('chores:taskPage.reminders.onDue')
  return t(
    `chores:taskPage.reminders.${offset < 0 ? 'before' : 'after'}.${unit}`,
    { count: Math.abs(offset) },
  )
}

/** One reminder in words, several as a count. */
export const describeReminders = (templates, t) =>
  templates.length === 1
    ? describeReminder(templates[0], t)
    : t('chores:remind.reminder', { count: templates.length })

export const describeTaskReminders = (task, t) => {
  const templates = task.notificationMetadata?.templates
  const adaptive = hasAdaptiveReminder(task)
  const fixed =
    adaptive && templates?.length > 1
      ? t('chores:taskPage.reminders.fixed', { count: templates.length })
      : templates?.length > 0 && describeReminders(templates, t)
  return [adaptive && t('chores:taskPage.reminders.adaptive'), fixed]
    .filter(Boolean)
    .join(' · ')
}
