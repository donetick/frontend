import { DAYS } from '../WeekdayUtils.js'

export const templateInterval = value =>
  value.match(/^every (?:(\d+) )?(day|week|month|year)s?$/)
export const templateWeekdays = value => DAYS.filter(day => value.includes(day))

// Display localized names but keep the importer's English recurrence phrase.
export function describeTemplateRepeat(value, t, { shortDay = false } = {}) {
  const interval = templateInterval(value)
  if (interval) {
    const unit = interval[2] + 's'
    return interval[1]
      ? t(`repeatChip.every.${unit}`, { count: Number(interval[1]) })
      : t(`repeatChip.everyUnit.${unit}`)
  }
  const days = templateWeekdays(value)
  if (!days.length) return value
  if (days.length === 7) return t('repeatChip.daily')
  if (days.length === 1 && !shortDay) return t(`repeat.days.${days[0]}`)
  const short = day => t(`repeat.daysShort.${day}`)
  // A single run can wrap across the week, e.g. Sunday to Thursday.
  const starts = days.filter(
    day => !days.includes(DAYS[(DAYS.indexOf(day) + 6) % 7]),
  )
  if (days.length > 2 && starts.length === 1) {
    const last = DAYS[(DAYS.indexOf(starts[0]) + days.length - 1) % 7]
    return `${short(starts[0])}–${short(last)}`
  }
  return days.map(short).join(', ')
}
