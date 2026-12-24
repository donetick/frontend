const UNIT_MINUTES = { m: 1, h: 60, d: 24 * 60 }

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
