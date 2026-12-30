import moment from 'moment'

import { isCustomFrequency, nextOccurrence } from './RepeatPattern.js'
import { getTaskKind, TASK_KIND } from './TaskDetail.js'

// A repeat can stop, on a day or after a number of times, and can keep to a
// part of the year. Both are stored with it as `scheduleBounds`. The start is
// the due date, so it is not kept a second time.

export const ENDS = Object.freeze({
  DATE: 'date',
  NEVER: 'never',
  TIMES: 'times',
})

const DAY_ONLY = 'YYYY-MM-DD'
const MONTH_DAY = 'MM-DD'
const YEARS_AHEAD = 10
const MAX_STEPS = 4000

export const supportsBounds = repeat =>
  getTaskKind(repeat) === TASK_KIND.REPEATING

/** Repeats based on habits have no dates to leave out. */
export const supportsSeason = repeat =>
  supportsBounds(repeat) && repeat.frequencyType !== 'adaptive'

/**
 * The limits of a repeat: `season` is `{ start, end }` as MM-DD, or null.
 * `stop` is `{ date }`, `{ limit }` or null, where the limit counts every time
 * the task was ever done.
 */
export const boundsOf = repeat => {
  const { activePeriod, stopRepeating } =
    repeat?.frequencyMetadata?.scheduleBounds || {}
  const season =
    activePeriod?.type === 'seasonal' && supportsSeason(repeat)
      ? {
          end: activePeriod.end || '12-31',
          start: activePeriod.start || '01-01',
        }
      : null
  let stop = null
  if (stopRepeating?.type === 'date' && stopRepeating.date) {
    stop = { date: stopRepeating.date }
  } else if (
    stopRepeating?.type === 'completions' &&
    stopRepeating.completionLimit > 0
  ) {
    stop = { limit: stopRepeating.completionLimit }
  }
  return { season, stop }
}

/** The metadata with these limits, and none of the ones it had. */
export const withBounds = (metadata, { season, stop }) => {
  const { scheduleBounds: _replaced, ...rest } = metadata || {}
  if (!season && !stop) return rest
  return {
    ...rest,
    scheduleBounds: {
      activePeriod: season
        ? { end: season.end, start: season.start, type: 'seasonal' }
        : { type: 'always' },
      stopRepeating: stop?.date
        ? { date: stop.date, type: 'date' }
        : stop
          ? { completionLimit: stop.limit, type: 'completions' }
          : { type: 'never' },
    },
  }
}

export function defaultSeason(start) {
  const date = moment(start ?? undefined)
    .locale('en')
    .startOf('month')
  return {
    start: date.format(MONTH_DAY),
    end: date.clone().add(5, 'months').endOf('month').format(MONTH_DAY),
  }
}

/** Whether a day is in season. One that ends before it starts spans New Year. */
export const isInSeason = (date, season) => {
  if (!season) return true
  const day = moment(date).locale('en').format(MONTH_DAY)
  return season.start <= season.end
    ? day >= season.start && day <= season.end
    : day >= season.start || day <= season.end
}

/** The last day of a length like 10 days, which `first` is a part of. */
export const lastDayOfLength = (first, { count, unit }) =>
  moment(first).startOf('day').add(count, unit).subtract(1, 'day')

const isAfterStop = (date, stop) =>
  Boolean(stop?.date) && moment(date).format(DAY_ONLY) > stop.date

// The next one, at the same time of day.
const step = (repeat, date) => {
  const next = nextOccurrence(repeat, date)
  if (
    !isCustomFrequency(repeat.frequencyType) ||
    repeat.frequencyType === 'interval'
  ) {
    return next
  }
  const from = moment(date)
  return next.set({
    hour: from.hour(),
    millisecond: from.millisecond(),
    minute: from.minute(),
    second: from.second(),
  })
}

/**
 * The first date in season, from `date` on, or null when there is none. Like on
 * the server, it is reached by repeating rather than by jumping to the start of
 * the season, so every other week stays every other week.
 */
export const firstInSeason = (repeat, date, season) => {
  let next = moment(date)
  const horizon = moment(date).add(YEARS_AHEAD, 'years')
  while (!isInSeason(next, season)) {
    next = step(repeat, next)
    if (next.isAfter(horizon)) return null
  }
  return next
}

/**
 * What limits make of a repeat that is due on `first`: its first few dates, and
 * the `last` one if that can be known. `times` is how many are still to do.
 */
export const boundedDates = (
  repeat,
  first,
  { season, stop, times = null },
  count = 3,
) => {
  const dates = []
  let next = firstInSeason(repeat, first, season)
  const ends = times !== null || Boolean(stop?.date)
  if (!next || isAfterStop(next, stop)) return { dates, last: null }
  // Only the first is known when the others wait for it to be done.
  const isOpen =
    repeat.frequencyType === 'adaptive' ||
    (repeat.isRolling &&
      !['day_of_the_month', 'days_of_the_week'].includes(repeat.frequencyType))
  if (isOpen) return { dates: [next], last: null }

  let last = next
  let done = 0
  for (let i = 0; i < MAX_STEPS; i++) {
    if (dates.length < count) dates.push(next)
    last = next
    done += 1
    if (!ends && dates.length === count) return { dates, last: null }
    if (times !== null && done >= times) return { dates, last }
    next = firstInSeason(repeat, step(repeat, next), season)
    if (!next || isAfterStop(next, stop)) return { dates, last }
  }
  return { dates, last: null }
}

/** How many more times a task is to be done, or null when that isn't set. */
export const timesLeft = task => {
  const { stop } = boundsOf(task)
  return stop?.limit
    ? Math.max(0, stop.limit - (task.completedCount || 0))
    : null
}

/** Whether nothing comes after the date a task is due now. */
export const isLastOne = task => {
  const { season, stop } = boundsOf(task)
  if (!stop || !task.nextDueDate) return false
  if (stop.limit) return timesLeft(task) <= 1
  if (task.isRolling || task.frequencyType === 'adaptive') return false
  const next = firstInSeason(task, step(task, task.nextDueDate), season)
  return !next || isAfterStop(next, stop)
}

/** Whether a task is archived because its repeat came to its end. */
export const hasEnded = task =>
  task.isActive === false &&
  !task.nextDueDate &&
  Boolean(task.frequencyType) &&
  supportsBounds(task) &&
  Boolean(boundsOf(task).stop)

/** What changes when a task gets these limits. */
export const boundsFields = (task, { season, stop }) => {
  const due =
    season && task.nextDueDate
      ? firstInSeason(task, task.nextDueDate, season)
      : null
  return {
    frequencyMetadata: {
      ...withBounds(task.frequencyMetadata, { season, stop }),
      // The server reads the days in this timezone.
      timezone:
        task.frequencyMetadata?.timezone ||
        Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    ...(due && { nextDueDate: due.toISOString() }),
  }
}

/** i18n key of what is wrong with limits, or null when they can be saved. */
export const getBoundsError = (task, { season, stop, times = null }) => {
  if (times !== null && !(Number(times) > 0)) return 'errTimes'
  if (stop && 'date' in stop && !stop.date) return 'errDate'
  const due = task.nextDueDate
  if (!due) return null
  const first = firstInSeason(task, due, season)
  if (!first) return 'errSeason'
  return isAfterStop(first, stop) ? 'errEndsBefore' : null
}

/**
 * A date moved past the last day takes that day along. The server would
 * otherwise see nothing left to do, and end the task without it being done.
 */
export const keepStopAhead = task => {
  const { season, stop } = boundsOf(task)
  if (!task.nextDueDate || !isAfterStop(task.nextDueDate, stop)) return task
  return {
    ...task,
    frequencyMetadata: withBounds(task.frequencyMetadata, {
      season,
      stop: { date: moment(task.nextDueDate).format(DAY_ONLY) },
    }),
  }
}

/**
 * Starts an ended repeat again, without its end. It goes on from the date that
 * was done last, on the first one that isn't already in the past.
 */
export const keepRepeatingFields = (task, last, now = moment()) => {
  const { season } = boundsOf(task)
  const today = moment(now).startOf('day')
  let next = moment(
    (task.isRolling && last?.performedAt) || last?.dueDate || today,
  )
  if (task.isRolling && last?.dueDate) {
    const due = moment(last.dueDate)
    next.set({ hour: due.hour(), minute: due.minute(), second: due.second() })
  }
  // No fixed dates to follow: tomorrow, and habits take over from there.
  if (task.frequencyType === 'adaptive') {
    next = moment(today).add(1, 'day').endOf('day').milliseconds(0)
  } else {
    do next = step(task, next)
    while (next.isBefore(today))
    next = firstInSeason(task, next, season) || next
  }
  return {
    frequencyMetadata: withBounds(task.frequencyMetadata, {
      season,
      stop: null,
    }),
    isActive: true,
    nextDueDate: next.toISOString(),
  }
}
