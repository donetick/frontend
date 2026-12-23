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

const hasDay = ({ start }) =>
  ['day', 'weekday'].some(part => start.isCertain(part))
// "mon-fri at 9am" is read as a range with the time on its end.
const clockOf = ({ end, start }) =>
  [start, end].find(part => part?.isCertain('hour'))

const toDate = start => {
  const date = start.date()
  // 23:59:59 stands for "sometime that day".
  if (!start.isCertain('hour')) date.setHours(23, 59, 59, 0)
  return date
}

const findDates = (text, { language, now }) =>
  language
    .parseDates(text, now)
    .map(({ end, index, start, text: matched }) => ({
      end,
      span: { end: index + matched.length, start: index },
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
const nextOccurrence = (due, { frequencyMetadata, frequencyType }, now) => {
  const next = new Date(due)
  if (frequencyType === 'days_of_the_week') {
    while (next <= now || !isRepeatDay(next, frequencyMetadata)) {
      next.setDate(next.getDate() + 1)
    }
  } else if (next <= now && frequencyType === 'daily') {
    next.setDate(next.getDate() + 1)
  } else if (next <= now && frequencyType === 'interval') {
    next.setDate(next.getDate() + 7)
  }
  return next
}

/**
 * The due date in the text as `{ spans, value }`, or null. A repeat usually
 * holds a date of its own ("every monday"), and its time can be elsewhere:
 * "every monday yoga at 5pm".
 */
export const findDueDate = (text, { language, now, repeat }) => {
  const dates = findDates(text, { language, now })
  const only = date =>
    date ? { spans: [date.span], value: toDate(date.start) } : null
  if (!repeat) return only(dates[0])

  const inside = dates.filter(({ span }) => overlaps(span, repeat.span))
  const outside = dates.filter(date => !inside.includes(date))
  const starting = outside.find(({ isStart }) => isStart)
  if (starting) return only(starting)

  const own = inside[0]
  // The "2 weeks" of "every 2 weeks" is a length, so a real day beats it.
  if (!repeat.dueDate && !own?.start.isCertain('weekday')) {
    const day = outside.find(hasDay)
    if (day && repeat.value.frequencyType !== 'day_of_the_month') {
      return only(day)
    }
  }

  const time =
    inside.find(clockOf) || outside.find(date => clockOf(date) && !hasDay(date))
  const first = repeat.dueDate || (own && toDate(own.start))
  if (!first) return only(time || outside[0])
  const due = new Date(first)
  if (time) {
    const at = clockOf(time).date()
    due.setHours(at.getHours(), at.getMinutes(), 0, 0)
  }
  return {
    spans: [own, time].filter(Boolean).map(({ span }) => span),
    value: nextOccurrence(due, repeat.value, now),
  }
}
