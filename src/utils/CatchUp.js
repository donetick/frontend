import moment from 'moment'

import { activeDueDate } from './TaskDates.js'

// Older servers don't return plannedFor. Keep the original date actionable
// for deadline-bound work and for tasks waiting for approval.
export const canPlan = task =>
  task.plannedFor !== undefined &&
  task.isActive !== false &&
  !task._pendingCreate &&
  task.status !== 3 &&
  !(task.deadlineOffset > 0) &&
  Boolean(task.nextDueDate) &&
  !task.onHold

export const dayOf = date => moment(date).format('YYYY-MM-DD')

// Match the app's date-only convention, including on daylight saving days.
export const planTimestamp = day =>
  moment(day, 'YYYY-MM-DD', true).endOf('day').milliseconds(0).toISOString()

// Calendar days in the user's timezone. On the weekend, offer the days
// still available this weekend. Next week always starts next Monday.
export function planDays(mode, now = new Date()) {
  const today = moment(now).startOf('day')
  const weekday = today.isoWeekday()
  let offset = 1
  let count = mode
  if (mode === 'weekend') {
    offset = Math.max(0, 6 - weekday)
    count = weekday === 7 ? 1 : 2
  } else if (mode === 'next-week') {
    offset = 8 - weekday
    count = 7
  }
  return Array.from({ length: count }, (_, i) =>
    dayOf(today.clone().add(offset + i, 'days')),
  )
}

// Moment clamps e.g. January 31 to the last day of February.
export function quickDays(now = new Date()) {
  return {
    today: dayOf(now),
    tomorrow: dayOf(moment(now).add(1, 'day')),
    nextWeek: planDays('next-week', now)[0],
    nextMonth: dayOf(moment(now).add(1, 'month')),
  }
}

// Prefer the earliest light day, counting existing work and each placement.
export function spreadTasks(tasks, workload, mode, now = new Date()) {
  const loads = planDays(mode, now).map(day => ({ day, count: 0 }))
  const moving = new Set(tasks.map(task => task.id))
  for (const task of workload) {
    const date = activeDueDate(task)
    if (
      !date ||
      moving.has(task.id) ||
      task.status === 3 ||
      task.isActive === false
    )
      continue
    const key = dayOf(date)
    const slot = loads.find(item => item.day === key)
    if (slot) slot.count++
  }
  return Object.fromEntries(
    tasks.map(task => {
      const slot = loads.reduce((best, item) =>
        item.count < best.count ? item : best,
      )
      slot.count++
      return [task.id, slot.day]
    }),
  )
}
