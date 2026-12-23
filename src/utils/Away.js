// Rules for people being away: whose dates count, who may change them, what a
// person decided per task, and which reminders this device should still plan.
// Dates are civil ("2026-12-24") in the period's own timezone.

export const AWAY_ACTION = Object.freeze({
  COVER: 'cover',
  KEEP: 'keep',
  WAIT: 'wait',
})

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

// ── Review ──
// Choices are held as { [choiceKey]: { action, coverUserId } } and only for
// tasks that differ from what would happen anyway.

export const choiceKey = ({ choreId, userId }) => `${choreId}:${userId}`

const ids = ({ choreId, userId }) => ({ choreId, userId })

export const choicesFromPeriod = period =>
  Object.fromEntries(
    (period?.choices || []).map(choice => [
      choiceKey(choice),
      { action: choice.action, coverUserId: choice.coverUserId ?? null },
    ]),
  )

const defaultOf = task => ({
  action: task.defaultAction,
  coverUserId: task.defaultCoverUserId ?? null,
})

const isSame = (a, b) =>
  a.action === b.action &&
  (a.action !== AWAY_ACTION.COVER || a.coverUserId === b.coverUserId)

// Someone picked earlier may have left, or be going away too.
const isPossible = (task, choice) =>
  choice.action !== AWAY_ACTION.COVER ||
  Boolean(task.coverOptions?.includes(choice.coverUserId))

const outcomeOf = (task, choices) => {
  const choice = choices[choiceKey(task)]
  return choice && isPossible(task, choice) ? choice : defaultOf(task)
}

export const applyChoices = (tasks, choices) =>
  tasks.map(task => ({ ...task, ...outcomeOf(task, choices) }))

export const setChoice = (choices, task, outcome) => {
  const { [choiceKey(task)]: _previous, ...others } = choices
  return isSame(outcome, defaultOf(task))
    ? others
    : { ...others, [choiceKey(task)]: outcome }
}

/**
 * What to send. Saving replaces every choice, so the ones in `period` for tasks
 * outside this list (due later than it looks ahead, say) are sent along as they
 * were. Nothing else is saved that wasn't shown.
 */
export const choicesToSave = (tasks, choices, period) => {
  const listed = new Set(tasks.map(choiceKey))
  const unlisted = (period?.choices || []).filter(
    choice => !listed.has(choiceKey(choice)),
  )
  const chosen = tasks
    .map(task => ({ ...outcomeOf(task, choices), task }))
    .filter(({ task, ...outcome }) => !isSame(outcome, defaultOf(task)))
    .map(({ task, ...outcome }) => ({ ...outcome, ...ids(task) }))
  return [...chosen, ...unlisted].map(({ action, coverUserId, ...choice }) => ({
    action,
    ...ids(choice),
    ...(action === AWAY_ACTION.COVER && { coverUserId }),
  }))
}

/**
 * Tasks grouped by what happens to them: handed over, one group per person and
 * the busiest first, then waiting, then kept.
 */
export const groupByOutcome = tasks => {
  const groups = new Map()
  for (const task of tasks) {
    const isCover = task.action === AWAY_ACTION.COVER
    const key = isCover ? `cover:${task.coverUserId}` : task.action
    if (!groups.has(key)) {
      groups.set(key, {
        action: task.action,
        coverUserId: isCover ? task.coverUserId : null,
        key,
        tasks: [],
      })
    }
    groups.get(key).tasks.push(task)
  }
  const order = [AWAY_ACTION.COVER, AWAY_ACTION.WAIT, AWAY_ACTION.KEEP]
  for (const group of groups.values()) {
    group.tasks.sort(
      (a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate),
    )
  }
  return [...groups.values()].sort(
    (a, b) =>
      order.indexOf(a.action) - order.indexOf(b.action) ||
      b.tasks.length - a.tasks.length,
  )
}

// ── Reminders planned on this device ──

/** This person's periods, ready to test many reminders against. */
export const reminderBlocks = (periods, userId) =>
  (periods || [])
    .filter(period => period.userId === userId)
    .map(period => ({
      ...awayWindow(period),
      keeps: new Set(
        (period.choices || [])
          .filter(
            choice =>
              choice.userId === userId && choice.action === AWAY_ACTION.KEEP,
          )
          .map(choice => choice.choreId),
      ),
    }))

/**
 * Whether a reminder should still arrive. None do for a task on hold. While its
 * person is away they hear only about tasks they kept, so a reminder is dropped
 * when it would arrive then, or is about something due then, which will wait or
 * be done by someone else.
 */
export const shouldRemind = (chore, remindAt, blocks) => {
  if (chore.onHold) return false
  const due = new Date(chore.nextDueDate)
  return !blocks.some(
    block =>
      !block.keeps.has(chore.id) &&
      (contains(block, remindAt) || contains(block, due)),
  )
}
