import { intlLocale } from '../../../utils/IntlFormat.js'
import { DAYS, sortWeekdays } from '../../../utils/WeekdayUtils.js'

const positive = value => Number.isFinite(value) && value > 0

const weekdayList = (days, weekly, language) => {
  if (
    !Array.isArray(days) ||
    !days.length ||
    !days.every(day => DAYS.includes(day))
  )
    return null
  const formatter = new Intl.DateTimeFormat(language, {
    weekday: days.length > 2 ? 'short' : 'long',
    timeZone: 'UTC',
  })
  // The names are calendar days in the task's timezone. Use a known Monday
  // for translation only, so a local UTC offset can't shift the weekday.
  const names = sortWeekdays(days).map(day =>
    formatter.format(Date.UTC(2024, 0, 1 + DAYS.indexOf(day))),
  )
  return new Intl.ListFormat(language, {
    type: weekly ? 'conjunction' : 'disjunction',
  }).format(names)
}

const describePattern = (pattern, t, language, duration) => {
  const { cycleDays, dayOfMonth, days, intervalDays, type, weekly } = pattern
  const interval = positive(intervalDays) && duration.format(intervalDays)
  switch (type) {
    case 'learning':
      return t('chores:taskPage.adaptive.learning')
    case 'interval':
      if (intervalDays === 1) return t('chores:taskPage.adaptive.daily')
      return interval && t('chores:taskPage.adaptive.interval', { interval })
    case 'weekdays': {
      const names = weekdayList(days, weekly, language)
      if (!names) return null
      return weekly
        ? t('chores:taskPage.adaptive.weekly', { days: names })
        : interval &&
            t('chores:taskPage.adaptive.preferred', { days: names, interval })
    }
    case 'day_of_month':
      return (
        interval &&
        Number.isInteger(dayOfMonth) &&
        dayOfMonth >= 1 &&
        dayOfMonth <= 31 &&
        t('chores:taskPage.adaptive.monthDay', { day: dayOfMonth, interval })
      )
    case 'cycle':
      return (
        Array.isArray(cycleDays) &&
        cycleDays.length >= 2 &&
        cycleDays.every(positive) &&
        t('chores:taskPage.adaptive.cycle', {
          gaps: cycleDays.map(gap => duration.format(gap)).join(' → '),
        })
      )
    default:
      return null
  }
}

// Describe the server's observations only. Neither the average interval nor
// the suggested reminder determines the date shown in the due row.
export const describeAdaptive = (pattern, due, t, { fmt, language }) => {
  if (!pattern) return null
  const locale = intlLocale(language)
  const duration = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'day',
    unitDisplay: 'long',
  })
  const summary = describePattern(pattern, t, language, duration)
  if (!summary) return null

  const {
    completions,
    confidence,
    suggestedReminderAt,
    typicalMaxDays: max,
    typicalMinDays: min,
  } = pattern
  const learning = pattern.type === 'learning'
  const evidence = [
    !learning &&
      ['learning', 'low', 'medium', 'high'].includes(confidence) &&
      t(`chores:taskPage.adaptive.confidence.${confidence}`),
    Number.isInteger(completions) &&
      completions >= 0 &&
      t('chores:taskPage.adaptive.samples', { count: completions }),
    !learning &&
      positive(min) &&
      positive(max) &&
      min < max &&
      t('chores:taskPage.adaptive.range', {
        min: min.toLocaleString(locale),
        max: duration.format(max),
      }),
  ]
    .filter(Boolean)
    .join(' · ')

  const suggestion =
    !learning &&
    typeof suggestedReminderAt === 'string' &&
    /^\d{4}-\d{2}-\d{2}T/.test(suggestedReminderAt) &&
    Date.parse(suggestedReminderAt) < Date.parse(due)
      ? t('chores:taskPage.adaptive.suggestion', {
          when: fmt.dateTime(suggestedReminderAt),
        })
      : null
  return { summary, evidence, suggestion }
}
