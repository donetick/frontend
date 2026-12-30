// Rules for people being away: whose dates count, who may change them, and which
// reminders this device should still plan. Dates are civil ("2026-12-24") in the
// period's own timezone.

const partsIn = (instant, timeZone) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      day: 'numeric',
      hour: 'numeric',
      hourCycle: 'h23',
      minute: 'numeric',
      month: 'numeric',
      second: 'numeric',
      timeZone,
      year: 'numeric',
    })
      .formatToParts(instant)
      .map(({ type, value }) => [type, Number(value)]),
  )

/** The moment a civil date begins in a timezone, or null without a date. */
export const startOfCivilDate = (date, timeZone) => {
  if (!date) return null
  const [year, month, day] = date.split('-').map(Number)
  const wall = Date.UTC(year, month - 1, day)
  const offsetAt = instant => {
    const p = partsIn(instant, timeZone)
    return (
      Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - instant
    )
  }
  try {
    // The second pass settles dates right after the clocks change.
    const guess = wall - offsetAt(wall)
    return new Date(wall - offsetAt(guess))
  } catch {
    // A timezone this device doesn't know.
    return new Date(year, month - 1, day)
  }
}

/** When a period begins and ends. `end` is null when it is open-ended. */
export const awayWindow = ({ returnDate, startDate, timezone }) => ({
  end: startOfCivilDate(returnDate, timezone),
  start: startOfCivilDate(startDate, timezone),
})

const contains = ({ end, start }, moment) =>
  moment >= start && (!end || moment < end)

/** Away right now. The dates decide too, as an offline copy can be old. */
export const isAwayNow = (period, now = new Date()) => {
  const { end, start } = awayWindow(period)
  if (end && now >= end) return false
  return period.status === 'active' || now >= start
}

const isOver = (period, now) => {
  const { end } = awayWindow(period)
  return Boolean(end && now >= end)
}

/** A person's period, whether it has started or not. */
export const findAway = (periods, userId, now = new Date()) =>
  periods?.find(period => period.userId === userId && !isOver(period, now)) ??
  null

export const currentAway = (periods, now = new Date()) =>
  (periods || []).filter(period => !isOver(period, now))

/**
 * The civil date a task on hold is expected back. The server sends a moment;
 * shown in another timezone, that could name the day before.
 */
export const onHoldReturnDate = (chore, periods) => {
  if (!chore?.onHoldUntil) return null
  const until = new Date(chore.onHoldUntil).getTime()
  const period = periods?.find(
    item => awayWindow(item).end?.getTime() === until,
  )
  if (period) return period.returnDate
  const local = new Date(until)
  const pad = value => String(value).padStart(2, '0')
  return `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`
}

/**
 * Whose time away someone may set: their own, their sub-accounts', and as an
 * admin or manager anyone's in the circle.
 */
export const getAwayPeople = ({ childIds = [], members = [], userId }) => {
  const active = members.filter(member => member.isActive !== false)
  const role = active.find(member => member.userId === userId)?.role
  const canSetAnyone = role === 'admin' || role === 'manager'
  return active
    .filter(
      member =>
        member.userId === userId ||
        canSetAnyone ||
        childIds.includes(member.userId),
    )
    .sort((a, b) => (b.userId === userId) - (a.userId === userId))
}

/** When this person is away, ready to test many reminders against. */
export const reminderBlocks = (periods, userId) =>
  (periods || []).filter(period => period.userId === userId).map(awayWindow)

/**
 * Whether a reminder should still arrive. None do for a task on hold, or while
 * its person is away. One about something due in that time is dropped too: by
 * then the task waits or is someone else's.
 */
export const shouldRemind = (chore, remindAt, blocks) => {
  if (chore.onHold) return false
  const due = new Date(chore.plannedFor ?? chore.nextDueDate)
  return !blocks.some(
    block => contains(block, remindAt) || contains(block, due),
  )
}
