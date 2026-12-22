import moment from 'moment'

import {
  firstMatchingDay,
  isCustomFrequency,
  repeatFields,
} from './TaskDraft.js'
import { DAYS, sortWeekdays } from './WeekdayUtils.js'

// The custom repeat form asks "every how many of what, and on which days". The
// server has three separate kinds for that, with limits of their own: picked
// weekdays only work every week and picked dates only every month. Anything
// longer keeps to the due date. This is where one becomes the other.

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
export const OCCURRENCES = [1, 2, 3, 4, -1]
export const UNITS = ['days', 'weeks', 'months', 'years', 'hours']

// "Every 1 week" is just "every week", which reads better and is set in a tap.
const SIMPLE_BY_UNIT = {
  days: 'daily',
  months: 'monthly',
  weeks: 'weekly',
  years: 'yearly',
}
const UNIT_BY_SIMPLE = Object.fromEntries(
  Object.entries(SIMPLE_BY_UNIT).map(([unit, type]) => [type, unit]),
)

export const isSimpleFrequency = type => type in UNIT_BY_SIMPLE

const weekdayOf = day => DAYS[day.isoWeekday() - 1]
const byMonth = (a, b) => MONTHS.indexOf(a) - MONTHS.indexOf(b)
const byOccurrence = (a, b) => OCCURRENCES.indexOf(a) - OCCURRENCES.indexOf(b)
const lowerCased = names => (names || []).map(name => name.toLowerCase())

/**
 * The form's answers for a repeat. What the repeat doesn't say is filled in
 * from the day it is due, so no choice ever opens onto an empty one.
 */
export const toRepeatForm = (repeat, dueDate) => {
  const day = moment(dueDate || undefined)
  const nth = Math.ceil(day.date() / 7)
  const metadata = repeat.frequencyMetadata || {}
  const form = {
    afterDone: false,
    date: day.date(),
    days: [weekdayOf(day)],
    every: 1,
    monthBy: 'date',
    months: [MONTHS[day.month()]],
    occurrences: [nth > 4 ? -1 : nth],
    skipMissed: false,
    someMonths: false,
    unit: 'weeks',
  }

  switch (repeat.frequencyType) {
    case 'daily':
    case 'weekly':
    case 'monthly':
    case 'yearly':
      return {
        ...form,
        afterDone: Boolean(repeat.isRolling),
        unit: UNIT_BY_SIMPLE[repeat.frequencyType],
      }
    case 'interval':
      return {
        ...form,
        afterDone: Boolean(repeat.isRolling),
        every: Number(repeat.frequency) || 1,
        unit: metadata.unit || 'days',
      }
    case 'days_of_the_week': {
      const byWeekOfMonth = metadata.weekPattern === 'week_of_month'
      return {
        ...form,
        days: lowerCased(metadata.days),
        skipMissed: Boolean(repeat.isRolling),
        ...(byWeekOfMonth && {
          monthBy: 'weekday',
          occurrences: (metadata.occurrences || []).map(Number),
          unit: 'months',
        }),
      }
    }
    case 'day_of_the_month': {
      const months = lowerCased(metadata.months)
      const someMonths = months.length < MONTHS.length
      return {
        ...form,
        date: Number(repeat.frequency) || form.date,
        ...(someMonths && { months }),
        skipMissed: Boolean(repeat.isRolling),
        someMonths,
        unit: 'months',
      }
    }
    default:
      return form
  }
}

/** Whether days can be picked, rather than following from the due date. */
export const picksDays = ({ afterDone, every, unit }) =>
  !afterDone && Number(every) === 1 && ['weeks', 'months'].includes(unit)

/** The repeat a filled-in form stands for. `anchor` is its time and timezone. */
export const fromRepeatForm = (form, anchor) => {
  const every = Number(form.every)
  if (!picksDays(form)) {
    const simple = every === 1 && SIMPLE_BY_UNIT[form.unit]
    return {
      frequency: every,
      frequencyMetadata: simple ? {} : { ...anchor, unit: form.unit },
      frequencyType: simple || 'interval',
      isRolling: form.afterDone,
    }
  }
  if (form.unit === 'months' && form.monthBy === 'date') {
    return {
      frequency: form.date,
      frequencyMetadata: {
        ...anchor,
        months: form.someMonths ? [...form.months].sort(byMonth) : MONTHS,
      },
      frequencyType: 'day_of_the_month',
      isRolling: form.skipMissed,
    }
  }
  const byWeekOfMonth = form.unit === 'months'
  return {
    frequency: 1,
    frequencyMetadata: {
      ...anchor,
      days: sortWeekdays(form.days),
      occurrences: byWeekOfMonth
        ? [...form.occurrences].sort(byOccurrence)
        : [],
      weekPattern: byWeekOfMonth ? 'week_of_month' : 'every_week',
    },
    frequencyType: 'days_of_the_week',
    isRolling: form.skipMissed,
  }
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

/** The first few days a task would be due on if this repeat were saved. */
export const upcomingDates = (task, repeat, count = 3) => {
  const dates = [moment(repeatFields(task, repeat).nextDueDate)]
  while (dates.length < count) {
    dates.push(nextOccurrence(repeat, dates[dates.length - 1]))
  }
  return dates
}

// Where the server goes next from a date picked in each month. It starts from
// the month it was done in unless that is the month it was due, so a date
// already gone by this month can still come up.
const nextMonthDate = ({ frequency, frequencyMetadata }, due, done) => {
  const base = done.isAfter(due) ? done : due
  const start = base.month() === due.month() ? 1 : 0
  for (let i = start; i < start + 12; i++) {
    const probe = base.toDate()
    probe.setMonth(probe.getMonth() + i)
    const month = (base.month() + i) % 12
    if (!frequencyMetadata.months.includes(MONTHS[month])) continue
    const day = moment(base).set({ date: 1, month, year: probe.getFullYear() })
    return day.date(Math.min(Number(frequency), day.daysInMonth()))
  }
  return null
}

/** When a task is due next, once the one due on `due` is done on `done`. */
export const nextAfterDone = (repeat, due, done) => {
  if (!repeat.isRolling) return nextOccurrence(repeat, due)
  return repeat.frequencyType === 'day_of_the_month'
    ? nextMonthDate(repeat, moment(due), moment(done))
    : nextOccurrence(repeat, done)
}

/**
 * What being late does, by example: a task due on `due` misses its next date
 * too and is done on `done`, which makes it due on `next`. The first two don't
 * change with how late tasks are handled, so the ways can be compared.
 */
export const lateExample = (task, form, anchor) => {
  const onTime = fromRepeatForm(
    { ...form, afterDone: false, skipMissed: true },
    anchor,
  )
  const [due, missed, third] = upcomingDates(task, onTime, 3)
  const dayAfter = moment(missed).add(1, 'day')
  // Late enough that skipping gets past the missed date.
  const done =
    [dayAfter, moment(third).subtract(1, 'day'), third].find(
      day =>
        day.isAfter(missed, 'day') &&
        !nextAfterDone(onTime, due, day).isBefore(day, 'day'),
    ) || dayAfter
  const next = nextAfterDone(fromRepeatForm(form, anchor), due, done)
  return { done, due, missed, next }
}
