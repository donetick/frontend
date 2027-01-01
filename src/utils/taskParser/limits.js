import moment from 'moment'

import {
  firstInSeason,
  isInSeason,
  lastDayOfLength,
  withBounds,
} from '../RepeatBounds.js'
import { firstMatchingDay } from '../RepeatPattern.js'
import { monthDay } from './dates.js'

// Limits only mean something next to the first due date: "for 10 days" counts
// from it, and "until March" is the first one after it.

const DAY_ONLY = 'YYYY-MM-DD'

// The first day the repeat falls on, at the time it is due.
const firstDue = (repeat, due) => {
  const day = firstMatchingDay(repeat, due)
  const time = moment(due)
  return day.set({
    hour: time.hour(),
    minute: time.minute(),
    second: time.second(),
  })
}

// The first time in season. A day someone chose is kept in step with ("every
// other tuesday"); without one, the repeat starts along with the season.
const startInSeason = (repeat, first, season, { isDay }) => {
  if (isInSeason(first, season)) return first
  const next = isDay && firstInSeason(repeat.value, first, season)
  if (next) return next
  const opens = moment(`${first.year()}-${season.start}`, DAY_ONLY)
  if (opens.isBefore(first, 'day')) opens.add(1, 'year')
  opens.set({
    hour: first.hour(),
    minute: first.minute(),
    second: first.second(),
  })
  if (repeat.dayOfMonth) {
    opens.date(
      monthDay(opens.year(), opens.month(), repeat.dayOfMonth).getDate(),
    )
  }
  const start = firstDue(repeat.value, opens)
  return isInSeason(start, season) ? start : null
}

const readStop = ({ lastDay, length, limit }, first) => {
  if (limit) return { limit }
  const last = length ? lastDayOfLength(first, length) : lastDay?.(first)
  if (!last || last.isBefore(first, 'day')) return null
  return { date: last.format(DAY_ONLY) }
}

/**
 * Puts the limits that hold on a repeat. Returns the `spans` that said so, and
 * the due date, which a season can move.
 */
export const applyLimits = (repeat, { season, stops }, dueDate, now) => {
  const due = dueDate?.value ?? repeat.dueDate ?? null
  let first = firstDue(repeat.value, due ?? moment(now).endOf('day'))
  const spans = []
  let value = due
  let kept = null
  if (season) {
    const start = startInSeason(repeat, first, season.value, {
      isDay: Boolean(dueDate?.isDay),
    })
    if (start) {
      if (!start.isSame(first)) value = start.toDate()
      first = start
      kept = season.value
      spans.push({ ...season.span, repeatPart: 'season' })
    }
  }
  let stop = null
  let length = null
  for (const candidate of stops) {
    stop = readStop(candidate, first)
    if (!stop) continue
    length = candidate.length ?? null
    spans.push({ ...candidate.span, repeatPart: 'stop' })
    break
  }
  return {
    dueDate: value,
    length,
    spans,
    value: {
      ...repeat.value,
      frequencyMetadata: withBounds(repeat.value.frequencyMetadata, {
        season: kept,
        stop,
      }),
    },
  }
}
