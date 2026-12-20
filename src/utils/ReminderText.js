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
