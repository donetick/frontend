import { keyframes } from '@mui/system'
import moment from 'moment'
import { useEffect, useMemo, useRef, useState } from 'react'

import { formatIntl, MONTH_DAY } from '../../../utils/IntlFormat'
import { activeDueDate } from '../../../utils/TaskDates'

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

export const shortDate = day => formatIntl(day, MONTH_DAY)

export const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const isRtl = () => document.documentElement.dir === 'rtl'

// The incoming page slides in from the side it was paged towards.
const slideIn = keyframes`
  from { opacity: 0; transform: translateX(var(--page-slide-from)); }
  to { opacity: 1; transform: none; }
`

/** Entrance for a week or month: 1 = paged forward, -1 = back, 0 = a fade. */
export const pageSlideSx = slide =>
  slide === 0
    ? fadeInSx
    : {
        '--page-slide-from': `${slide > 0 !== isRtl() ? 32 : -32}px`,
        animation: `${slideIn} 220ms cubic-bezier(0.25, 1, 0.5, 1)`,
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      }

// A swipe must be clearly sideways, so a vertical scroll that starts on the
// calendar isn't mistaken for one.
const SWIPE_MIN = 40

/**
 * Touch handlers that call `onPage(1)` or `onPage(-1)` on a horizontal swipe.
 * The element also needs `touchAction: 'pan-y'`.
 */
export const useSwipePaging = onPage => {
  const touchStart = useRef(null)
  return {
    onTouchStart: event => {
      const touch = event.touches[0]
      // A second finger makes it a pinch.
      touchStart.current =
        event.touches.length === 1
          ? { x: touch.clientX, y: touch.clientY }
          : null
    },
    onTouchEnd: event => {
      const start = touchStart.current
      touchStart.current = null
      if (!start) return
      const touch = event.changedTouches[0]
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return
      // Swiping towards the start edge brings the next page in from the end.
      onPage(dx < 0 !== isRtl() ? 1 : -1)
    },
  }
}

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
      if (!activeDueDate(chore)) continue
      const key = dayKey(activeDueDate(chore))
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
      if (activeDueDate(chore))
        months.add(moment(activeDueDate(chore)).format('YYYY-MM'))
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
