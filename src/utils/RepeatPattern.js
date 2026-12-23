import moment from 'moment'

// What each kind of repeat stands for, and the days it falls on.

export const CUSTOM_FREQUENCIES = [
  'interval',
  'days_of_the_week',
  'day_of_the_month',
]

export const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

// Indexed like Date.getDay().
const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
]

export const isCustomFrequency = type => CUSTOM_FREQUENCIES.includes(type)

// "Every 1 week" is just "every week", which reads better and is set in a tap.
export const SIMPLE_BY_UNIT = {
  days: 'daily',
  months: 'monthly',
  weeks: 'weekly',
  years: 'yearly',
}
export const UNIT_BY_SIMPLE = Object.fromEntries(
  Object.entries(SIMPLE_BY_UNIT).map(([unit, type]) => [type, unit]),
)

export const isSimpleFrequency = type => type in UNIT_BY_SIMPLE

// Typed repeats store "Monday", the pickers "monday"; the server takes either.
const includesName = (names, name) =>
  Boolean(names?.some(value => value.toLowerCase() === name))

export const matchesPattern = (
  day,
  { frequency, frequencyMetadata, frequencyType },
) => {
  const metadata = frequencyMetadata || {}
  if (frequencyType === 'days_of_the_week') {
    if (!includesName(metadata.days, WEEKDAYS[day.day()])) return false
    if (metadata.weekPattern !== 'week_of_month') return true
    const nth = Math.ceil(day.date() / 7)
    const isLast = day.date() + 7 > day.daysInMonth()
    return (metadata.occurrences || []).some(
      value => Number(value) === nth || (Number(value) === -1 && isLast),
    )
  }
  if (frequencyType === 'day_of_the_month') {
    return (
      includesName(metadata.months, MONTHS[day.month()]) &&
      day.date() === Math.min(Number(frequency), day.daysInMonth())
    )
  }
  return true
}

/** The first day, from today on, that fits a repeat pattern. */
export const firstMatchingDay = (repeat, from = moment()) => {
  const day = moment(from).startOf('day')
  for (let i = 0; i < 366; i++) {
    if (matchesPattern(day, repeat)) return day
    day.add(1, 'day')
  }
  return moment(from).startOf('day')
}

/** The occurrence after `date`, counted the way the server does. */
export const nextOccurrence = (repeat, date) => {
  const { frequency, frequencyMetadata, frequencyType } = repeat
  const day = moment(date)
  if (isCustomFrequency(frequencyType) && frequencyType !== 'interval') {
    return firstMatchingDay(repeat, day.add(1, 'day'))
  }
  const unit = UNIT_BY_SIMPLE[frequencyType] || frequencyMetadata.unit
  const count = Number(frequency)
  if (unit === 'days' || unit === 'weeks') return day.add(count, unit)
  // A month too short for the day runs over into the next one there, where
  // moment would stop at its end.
  const next = day.toDate()
  if (unit === 'months') next.setMonth(next.getMonth() + count)
  else next.setFullYear(next.getFullYear() + count)
  return moment(next)
}
