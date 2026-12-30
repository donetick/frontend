import { findPhrases, isWholeWord, overlaps } from './text.js'

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

// A date with no time of its own means "sometime that day".
const endOfDay = date => {
  date.setHours(23, 59, 59, 0)
  return date
}

/** `day` of a month, or the month's last day when it is shorter than that. */
export const monthDay = (year, month, day) => {
  const last = new Date(year, month + 1, 0).getDate()
  return endOfDay(new Date(year, month, Math.min(day, last)))
}

// `due` moved on by `count` repeats. Months keep to `day` where they have it.
const addRepeats = (due, { frequency, frequencyMetadata }, count, day) => {
  const amount = frequency * count
  const next = new Date(due)
  const { unit } = frequencyMetadata
  if (unit === 'days') next.setDate(due.getDate() + amount)
  else if (unit === 'weeks') next.setDate(due.getDate() + amount * 7)
  else {
    const months = unit === 'years' ? amount * 12 : amount
    const date = monthDay(due.getFullYear(), due.getMonth() + months, day)
    next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate())
  }
  return next
}

const hasDay = ({ start }) =>
  ['day', 'weekday'].some(part => start.isCertain(part))
// "mon-fri at 9am" is read as a range with the time on its end.
const clockOf = ({ end, start }) =>
  [start, end].find(part => part?.isCertain('hour'))

const toDate = start => {
  const date = start.date()
  return start.isCertain('hour') ? date : endOfDay(date)
}

// The day of one date at the time of another, if there is one.
const withClock = (start, time) => {
  const date = toDate(start)
  if (time) {
    const at = clockOf(time).date()
    date.setHours(at.getHours(), at.getMinutes(), 0, 0)
  }
  return date
}

const findDates = (text, { language, now }) =>
  language
    .parseDates(text, now)
    .map(({ end, index, start, text: matched }) => ({
      end,
      span: { end: index + matched.trimEnd().length, start: index },
      start,
    }))
    .filter(({ span }) => isWholeWord(text, span))
    .map(date => {
      const before = text.slice(0, date.span.start).trimEnd()
      const lead = findPhrases(before, language.startWords).find(
        ({ end }) => end === before.length,
      )
      return lead
        ? { ...date, isStart: true, span: { ...date.span, start: lead.start } }
        : date
    })

const isRepeatDay = (date, { days, occurrences }) => {
  const names = days.map(day => day.toLowerCase())
  if (!names.includes(WEEKDAYS[date.getDay()])) return false
  if (!occurrences) return true
  const nextWeek = new Date(date)
  nextWeek.setDate(date.getDate() + 7)
  return (
    occurrences.includes(Math.ceil(date.getDate() / 7)) ||
    (occurrences.includes(-1) && nextWeek.getMonth() !== date.getMonth())
  )
}

// The first time from `due` on that is still ahead and fits the repeat.
const nextOccurrence = (due, repeat, now, day = due.getDate()) => {
  const { frequencyMetadata, frequencyType } = repeat
  let next = new Date(due)
  if (frequencyType === 'days_of_the_week') {
    while (next <= now || !isRepeatDay(next, frequencyMetadata)) {
      next.setDate(next.getDate() + 1)
    }
  } else if (next <= now && frequencyType === 'daily') {
    next.setDate(next.getDate() + 1)
  } else if (frequencyType === 'interval') {
    for (let count = 1; next <= now; count++) {
      next = addRepeats(due, repeat, count, day)
    }
  }
  return next
}

/**
 * The due date in the text as `{ spans, value }`, or null. A repeat usually
 * holds a date of its own ("every monday"), and its time can be elsewhere:
 * "every monday yoga at 5pm". `start` is the first date of a range that was
 * already read. `isDay` says that the text names the day to start on.
 */
export const findDueDate = (text, { language, now, repeat, start }) => {
  const dates = findDates(text, { language, now })
  const only = date =>
    date ? { spans: [date.span], value: toDate(date.start) } : null
  if (!repeat) return only(dates[0])

  const inside = dates.filter(({ span }) => overlaps(span, repeat.span))
  const outside = dates.filter(date => !inside.includes(date))
  const timeOnly = outside.find(date => clockOf(date) && !hasDay(date))
  // Its time can be elsewhere: "starting friday for 10 days at 9am".
  const onDay = date => {
    const time = clockOf(date) ? date : timeOnly
    return {
      isDay: true,
      spans: [date, time !== date && time]
        .filter(part => part?.span)
        .map(({ span }) => span),
      value: withClock(date.start, time),
    }
  }
  const starting = start || outside.find(({ isStart }) => isStart)
  if (starting) return onDay(starting)

  const own = inside[0]
  // The "2 weeks" of "every 2 weeks" is a length, so a real day beats it.
  if (!repeat.dueDate && !own?.start.isCertain('weekday')) {
    const day = outside.find(hasDay)
    if (day && repeat.value.frequencyType !== 'day_of_the_month') {
      return onDay(day)
    }
  }

  const time = inside.find(clockOf) || timeOnly
  const first = repeat.dueDate || (own && toDate(own.start))
  if (!first) return only(time || outside[0])
  const due = new Date(first)
  if (time) {
    const at = clockOf(time).date()
    due.setHours(at.getHours(), at.getMinutes(), 0, 0)
  }
  return {
    isDay: Boolean(own?.start.isCertain('weekday')),
    spans: [own, time].filter(Boolean).map(({ span }) => span),
    value: nextOccurrence(due, repeat.value, now, repeat.dayOfMonth),
  }
}
