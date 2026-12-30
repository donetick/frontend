import { monthDay } from '../../dates.js'
import { findPhrases } from '../../text.js'

// English repeats. Whatever the language, a repeat comes out the way the
// server stores it: English day and month names and plural units.

const DAYS = {
  Monday: 'mondays?|mon',
  Tuesday: 'tuesdays?|tues|tue',
  Wednesday: 'wednesdays?|wed',
  Thursday: 'thursdays?|thurs|thur|thu',
  Friday: 'fridays?|fri',
  Saturday: 'saturdays?|sat',
  Sunday: 'sundays?|sun',
}
export const MONTHS = {
  January: 'january|jan',
  February: 'february|feb',
  March: 'march|mar',
  April: 'april|apr',
  May: 'may',
  June: 'june|jun',
  July: 'july|jul',
  August: 'august|aug',
  September: 'september|sept|sep',
  October: 'october|oct',
  November: 'november|nov',
  December: 'december|dec',
}
const ORDINALS = {
  1: 'first|1st|1',
  2: 'second|2nd|2',
  3: 'third|3rd|3',
  4: 'fourth|4th|4',
  5: 'fifth|5th|5',
  '-1': 'last',
}
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const WEEKEND = ['Saturday', 'Sunday']

const anyOf = words => `(?:${Object.values(words).join('|')})`
const listOf = item =>
  `${item}(?:(?:\\s*,\\s*(?:and\\s+|&\\s*)?|\\s+and\\s+|\\s*&\\s*|\\s+)${item})*`

export const DAY = anyOf(DAYS)
export const MONTH = anyOf(MONTHS)
const ORDINAL = anyOf(ORDINALS)
const DAY_NUMBER = '(3[01]|[12]\\d|0?[1-9])'

// The canonical names of the words listed in `text`, in the order typed.
export const namesIn = (text, words) => {
  const names = text
    .toLowerCase()
    .split(/[\s,&]+/)
    .map(word =>
      Object.keys(words).find(name =>
        new RegExp(`^(?:${words[name]})$`).test(word),
      ),
    )
    .filter(Boolean)
  return [...new Set(names)]
}

const interval = (frequency, unit, name) => ({
  frequency,
  frequencyType: 'interval',
  metadata: { unit },
  name,
})
const onDays = days => ({
  frequencyType: 'days_of_the_week',
  metadata: { days },
  name: `Every ${days.join(', ')}`,
})
const onNthDay = (ordinals, dayText) => {
  const [day] = namesIn(dayText, DAYS)
  return {
    frequencyType: 'days_of_the_week',
    metadata: {
      days: [day.toLowerCase()],
      occurrences: namesIn(ordinals, ORDINALS).map(Number),
      weekPattern: 'week_of_month',
    },
    name: `${ordinals} ${day} of the month`,
  }
}
// "sat to mon" runs over the end of the week.
const daysBetween = (first, last) => {
  const week = Object.keys(DAYS)
  const start = week.indexOf(namesIn(first, DAYS)[0])
  const end = week.indexOf(namesIn(last, DAYS)[0])
  const count = ((end - start + 7) % 7) + 1
  return [...week, ...week].slice(start, start + count)
}
const plural = unit => `${unit.toLowerCase().replace(/s$/, '')}s`

const nextMonthDay = (day, now) => {
  const inMonth = offset =>
    monthDay(now.getFullYear(), now.getMonth() + offset, day)
  return inMonth(0) > now ? inMonth(0) : inMonth(1)
}

// Tried in order, so a phrase comes before any shorter one it contains.
const RULES = [
  {
    source: `(?:(?:on\\s+)?(?:every|the)\\s+)?${DAY_NUMBER}(?:st|nd|rd|th)?\\s+of\\s+(?:every|each)\\s+month`,
    read: ([, day], now) => ({
      ...interval(1, 'months', `Every ${Number(day)} of every month`),
      dayOfMonth: Number(day),
      dueDate: nextMonthDay(Number(day), now),
    }),
  },
  {
    source: `(?:(?:on\\s+)?(?:every|the)\\s+)?(${listOf(ORDINAL)})\\s+(${DAY})\\s+of\\s+(?:(?:the|every|each)\\s+)?month`,
    read: ([, ordinals, day]) => onNthDay(ordinals, day),
  },
  {
    // "every 2 friday" is more likely a typo than a pattern.
    source: `every\\s+((?!\\d+\\s)${ORDINAL})\\s+(${DAY})`,
    read: ([, ordinal, day]) => onNthDay(ordinal, day),
  },
  {
    source: `every\\s+other\\s+(${DAY})`,
    read: ([, day]) =>
      interval(2, 'weeks', `Every other ${namesIn(day, DAYS)[0]}`),
  },
  {
    source: 'every\\s+other\\s+(days?|weeks?|months?|years?)',
    read: ([, unit]) =>
      interval(2, plural(unit), `Every other ${unit.toLowerCase()}`),
  },
  {
    source: 'every\\s+([1-9]\\d*)\\s+(days?|weeks?|months?|years?)',
    read: ([, count, unit]) =>
      interval(
        Number(count),
        plural(unit),
        `Every ${count} ${unit.toLowerCase()}`,
      ),
  },
  {
    source: 'every\\s+weekdays?',
    read: () => onDays(WEEKDAYS),
  },
  {
    source: 'every\\s+weekends?',
    read: () => onDays(WEEKEND),
  },
  {
    source: `every\\s+(${DAY})\\s*(?:-|–|to|through)\\s*(${DAY})`,
    read: ([, first, last]) => onDays(daysBetween(first, last)),
  },
  {
    source: `every\\s+(${listOf(DAY)})`,
    read: ([, days]) => onDays(namesIn(days, DAYS)),
  },
  {
    source: 'every\\s+(morning|noon|afternoon|evening|night)',
    read: ([, time]) => ({
      frequencyType: 'daily',
      metadata: { unit: 'days' },
      name: `Every ${time.toLowerCase()} daily`,
    }),
  },
  {
    source: 'bi[-\\s]?weekly',
    read: () => interval(2, 'weeks', 'Bi Weekly'),
  },
  {
    source: 'bi[-\\s]?monthly',
    read: () => interval(2, 'months', 'Bi Monthly'),
  },
  {
    source: 'every\\s+day|daily|everyday',
    read: () => interval(1, 'days', 'Every day'),
  },
  {
    source: 'every\\s+week|weekly',
    read: () => interval(1, 'weeks', 'Every week'),
  },
  {
    source: 'every\\s+month|monthly',
    read: () => interval(1, 'months', 'Every month'),
  },
  {
    source: 'every\\s+year|yearly|annually',
    read: () => interval(1, 'years', 'Every year'),
  },
  {
    // The ending is required: "2 of march madness tickets" is not a date.
    source: `(?:(?:on\\s+)?(?:every|the)\\s+)?${DAY_NUMBER}(?:st|nd|rd|th)\\s+of\\s+(${listOf(MONTH)})`,
    read: ([, day, monthText]) => {
      const months = namesIn(monthText, MONTHS)
      return {
        frequency: Number(day),
        frequencyType: 'day_of_the_month',
        metadata: { months, unit: 'days' },
        name: `Every ${Number(day)} days of ${months.join(', ')}`,
      }
    },
  },
]

/** The first repeat in the text as `{ dueDate, name, span, value }`, or null. */
export const findRepeat = (text, now = new Date()) => {
  for (const { read, source } of RULES) {
    const [match] = findPhrases(text, source)
    if (!match) continue
    const {
      dayOfMonth,
      dueDate = null,
      frequency = 1,
      frequencyType,
      metadata,
      name,
    } = read(match.captures, now)
    return {
      dayOfMonth,
      dueDate,
      name,
      span: { end: match.end, start: match.start },
      value: {
        frequency,
        frequencyMetadata: {
          days: [],
          months: [],
          time: now.toISOString(),
          unit: null,
          ...metadata,
        },
        frequencyType,
      },
    }
  }
  return null
}
