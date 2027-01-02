import i18n from 'i18next'
import moment from 'moment'

import { formatIntl, WEEKDAY_MONTH_DAY } from './IntlFormat'
import { DAYS, sortWeekdays } from './WeekdayUtils'

// These helpers are plain functions shared by several cards, so they read
// strings from the global i18next instance instead of taking `t` as a prop.
const tc = (key, options) => i18n.t(key, { ns: 'chores', ...options })

const MONTHS = [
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

// Day and month names are stored in English. Turn them into indexes before
// handing them to moment: moment().day('monday') parses with the active
// locale and silently lands on Sunday for any language but English.
const weekdayIndex = day => (DAYS.indexOf(day.toLowerCase()) + 1) % 7
const monthIndex = month => MONTHS.indexOf(String(month).toLowerCase())

const calendarFormats = timeFormat => {
  const at = format => (timeFormat ? `${format} ${timeFormat}` : format)
  // Escaped so moment does not read the translation's letters as tokens.
  const literal = key =>
    at(`[${i18n.t(key, { ns: 'common' }).replace(/]/g, '')}]`)
  return {
    sameDay: literal('calendar.today'),
    nextDay: literal('calendar.tomorrow'),
    nextWeek: at('dddd'),
    lastDay: literal('calendar.yesterday'),
    lastWeek: at('dddd'),
    sameElse: at('MMM D'),
  }
}

/**
 * Get the text to display for a chore's due date
 * @param {string|null} nextDueDate - The next due date of the chore
 * @param {Object} chore - The chore object (needed for nextDueDate null check)
 * @returns {string} The formatted due date text
 */
export const getDueDateChipText = (
  nextDueDate,
  chore,
  timeFormat = 'h:mm A',
) => {
  if (chore?.nextDueDate === null || nextDueDate === null)
    return tc('dueChip.noDueDate')

  const dueDate = moment(nextDueDate)
  const now = moment()

  // A date-only deadline is stored at 23:59:59. Compare local calendar days
  // so the time of day can't shift a relative label by a day.
  if (
    dueDate.hours() === 23 &&
    dueDate.minutes() === 59 &&
    dueDate.seconds() === 59
  ) {
    // Keep the local dates even in zones where a DST change skips midnight.
    const today = now.utc(true).startOf('day')
    const dueDay = dueDate.utc(true).startOf('day')
    const daysUntilDue = dueDay.diff(today, 'days')

    if (Math.abs(daysUntilDue) <= 1) {
      return dueDay.calendar(today, calendarFormats(null))
    }
    // Keep the short overdue label used by the card.
    if (daysUntilDue === -2) {
      return tc('dueChip.days', { count: -daysUntilDue })
    }
    return dueDay.from(today)
  }

  // if due in next 48 hours, we should show it in this format: Tomorrow 11:00
  const diff = dueDate.diff(now, 'hours')
  if (diff < 48 && diff > 0) {
    return dueDate.calendar(now, calendarFormats(timeFormat))
  }
  return dueDate.from(now)
}

/**
 * A due date spelled out for a detail screen: "Tomorrow, 2:00 PM", "Monday",
 * "Wed, Dec 16". Unlike the chip text it always names the day, and it leaves
 * out the time for tasks that are only due "sometime that day" (23:59:59).
 */
export const formatDueDate = (date, timeFormat = 'h:mm A') => {
  if (!date) return null
  const due = moment(date)
  const isDateOnly = due.format('HH:mm:ss') === '23:59:59'
  const literal = key => `[${i18n.t(key, { ns: 'common' }).replace(/]/g, '')}]`
  // Moment reads its calendar results as tokens. Escape the localized date.
  const absolute = () =>
    `[${formatIntl(due.toDate(), {
      ...WEEKDAY_MONTH_DAY,
      year: due.isSame(moment(), 'year') ? undefined : 'numeric',
    })}]`
  const day = due.calendar(null, {
    sameDay: literal('calendar.today'),
    nextDay: literal('calendar.tomorrow'),
    nextWeek: 'dddd',
    lastDay: literal('calendar.yesterday'),
    lastWeek: absolute,
    sameElse: absolute,
  })
  return isDateOnly ? day : `${day}, ${due.format(timeFormat)}`
}

/**
 * Get the color to use for a chore's due date chip
 * @param {string|null} nextDueDate - The next due date of the chore
 * @param {Object} chore - The chore object (needed for nextDueDate null check)
 * @returns {string} The color name for the chip
 */
export const getDueDateChipColor = (nextDueDate, chore) => {
  if (chore?.nextDueDate === null || nextDueDate === null) return 'neutral'

  const diff = moment(nextDueDate).diff(moment(), 'hours')

  if (diff < 48 && diff > 0) {
    return 'warning'
  }
  if (diff < 0) {
    return 'danger'
  }

  return 'neutral'
}

// Spanish calendar dates use the cardinal number (el 30, not el 30º).
export const formatRepeatDay = day =>
  moment.locale().split('-')[0] === 'es'
    ? String(day)
    : moment.localeData().ordinal(day)

export const getRecurrentChipText = chore => {
  // if chore.frequencyMetadata is type string then parse it otherwise assigned to the metadata:
  const metadata =
    typeof chore.frequencyMetadata === 'string'
      ? JSON.parse(chore.frequencyMetadata)
      : chore.frequencyMetadata

  const shortWeekday = day => moment().day(weekdayIndex(day)).format('ddd')
  const shortMonth = month => moment().month(monthIndex(month)).format('MMM')

  switch (chore.frequencyType) {
    case 'once':
    case 'always':
    case 'trigger':
    case 'daily':
    case 'adaptive':
    case 'weekly':
    case 'monthly':
    case 'yearly':
      return tc(`repeatChip.${chore.frequencyType}`)
    case 'days_of_the_week': {
      const days = sortWeekdays(
        (metadata?.days ?? []).map(d => d.toLowerCase()),
      )
      if (days.length > 4) {
        const skipped = DAYS.filter(day => !days.includes(day))
        return tc('repeatChip.dailyExcept', {
          days: skipped.map(shortWeekday).join(', '),
        })
      }
      return days.map(shortWeekday).join(', ')
    }
    case 'day_of_the_month': {
      const day = formatRepeatDay(chore.frequency)
      const months = (metadata?.months || MONTHS)
        .filter(m => monthIndex(m) >= 0)
        .sort((a, b) => monthIndex(a) - monthIndex(b))
      if (months.length > 6) {
        const skipped = MONTHS.filter(
          m => !months.some(selected => monthIndex(selected) === monthIndex(m)),
        )
        if (skipped.length === 0) return tc('repeatChip.monthlyOn', { day })
        return tc('repeatChip.monthlyOnExcept', {
          day,
          months: skipped.map(shortMonth).join(', '),
        })
      }
      return tc('repeatChip.dayOfMonths', {
        day,
        months: months.map(shortMonth).join(', '),
      })
    }
    case 'interval': {
      const unit = metadata?.unit ?? 'days'
      // A count of one gets its own wording ("Every week"). It can't be the
      // _one plural form, because some languages (Russian: 21, 31, …) use
      // that form for other counts too.
      if (chore.frequency === 1)
        return tc(`repeatChip.everyUnit.${unit}`, {
          defaultValue: `1 ${unit}`,
        })
      return tc(`repeatChip.every.${unit}`, {
        count: chore.frequency,
        defaultValue: `${chore.frequency} ${unit}`,
      })
    }
    default:
      return chore.frequencyType
  }
}
