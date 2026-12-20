import { keyframes } from '@mui/system'
import moment from 'moment'
import { useEffect, useMemo, useState } from 'react'

export const DAY_KEY = 'YYYY-MM-DD'

export const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

export const fadeInSx = {
  animation: `${fadeIn} 160ms cubic-bezier(0.25, 1, 0.5, 1)`,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}

export const dayKey = date => moment(date).format(DAY_KEY)

export const startOfWeek = (date, weekStart) =>
  moment(date)
    .startOf('day')
    .subtract((moment(date).day() - weekStart + 7) % 7, 'days')

// Only Sunday, Monday and Saturday are offered as week starts.
export const normalizeWeekStart = firstDayOfWeek =>
  [0, 1, 6].includes(firstDayOfWeek) ? firstDayOfWeek : 0

export const shortDate = day =>
  day.toDate().toLocaleDateString(moment.locale(), {
    day: 'numeric',
    month: 'short',
  })

export const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Today's date, kept current when the day rolls over with the page open. */
export const useToday = () => {
  const [today, setToday] = useState(() => moment().startOf('day'))
  useEffect(() => {
    const refresh = () => {
      const now = moment().startOf('day')
      setToday(prev => (prev.isSame(now) ? prev : now))
    }
    const interval = setInterval(refresh, 60 * 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}

/** Tasks bucketed by the day they are due, keyed by `dayKey`. */
export const useChoresByDay = chores =>
  useMemo(() => {
    const map = new Map()
    for (const chore of chores) {
      if (!chore.nextDueDate) continue
      const key = dayKey(chore.nextDueDate)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(chore)
    }
    return map
  }, [chores])

/** 'YYYY-MM' of every month that has a task due, for the month picker. */
export const useBusyMonths = chores =>
  useMemo(() => {
    const months = new Set()
    for (const chore of chores) {
      if (chore.nextDueDate)
        months.add(moment(chore.nextDueDate).format('YYYY-MM'))
    }
    return months
  }, [chores])

/** Short and long weekday names, in display order for the week start. */
export const weekdayNames = weekStart => {
  const names = moment.weekdaysMin()
  const long = moment.weekdays()
  return Array.from({ length: 7 }, (_, i) => {
    const index = (weekStart + i) % 7
    return { long: long[index], short: names[index] }
  })
}

/** "Today", "Tomorrow", "Yesterday" or null. */
export const relativeDayName = (day, today, t) =>
  day.isSame(today, 'day')
    ? t('common:calendar.today')
    : day.isSame(moment(today).add(1, 'day'), 'day')
      ? t('common:calendar.tomorrow')
      : day.isSame(moment(today).subtract(1, 'day'), 'day')
        ? t('common:calendar.yesterday')
        : null
