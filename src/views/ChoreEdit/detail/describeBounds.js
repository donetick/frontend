import moment from 'moment'

import {
  boundsOf,
  hasEnded,
  isLastOne,
  timesLeft,
} from '../../../utils/RepeatBounds'

const FULL_YEAR = 2000

/** "05-01" as "1 May". The year is a leap one, for 29 February. */
export const formatMonthDay = (value, language) =>
  new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long' }).format(
    moment(`${FULL_YEAR}-${value}`).toDate(),
  )

const describeSeason = ({ end, start }, t, language) => {
  const from = moment(`${FULL_YEAR}-${start}`)
  const to = moment(`${FULL_YEAR}-${end}`)
  // Whole months go without their days. February may end on either.
  const isWhole =
    from.date() === 1 && (to.date() === to.daysInMonth() || end === '02-28')
  const month = date =>
    new Intl.DateTimeFormat(language, { month: 'long' }).format(date.toDate())
  if (isWhole && from.isSame(to, 'month')) {
    return t('taskPage.bounds.onlyMonth', { month: month(from) })
  }
  return t('taskPage.bounds.season', {
    from: isWhole ? month(from) : formatMonthDay(start, language),
    to: isWhole ? month(to) : formatMonthDay(end, language),
  })
}

const describeStop = (task, stop, t, language) => {
  if (isLastOne(task)) return t('taskPage.bounds.lastOne')
  if (stop.date) {
    const date = moment(stop.date)
    return t('taskPage.bounds.until', {
      date: new Intl.DateTimeFormat(language, {
        day: 'numeric',
        month: 'short',
        ...(!date.isSame(moment(), 'year') && { year: 'numeric' }),
      }).format(date.toDate()),
    })
  }
  return t(
    task.completedCount > 0
      ? 'taskPage.bounds.moreTimes'
      : 'taskPage.bounds.times',
    { count: timesLeft(task) },
  )
}

/** The limits of a repeat in a few words, or null when it has none. */
export const describeBounds = (task, t, language) => {
  const { season, stop } = boundsOf(task)
  // Without the count, how many are left would be a guess.
  const isKnown = stop?.date || !task.id || task.completedCount != null
  // Once it has ended, the page says so itself.
  const showsStop = stop && isKnown && !hasEnded(task)
  const text = [
    showsStop && describeStop(task, stop, t, language),
    season && describeSeason(season, t, language),
  ]
    .filter(Boolean)
    .join(' · ')
  return text ? text[0].toLocaleUpperCase(language) + text.slice(1) : null
}
