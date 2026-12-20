import { useCallback, useState } from 'react'

const RANGE_KEY = 'choreCalendarRange'
export const CALENDAR_RANGES = ['month', 'week']

/**
 * Month or week: how far the calendar view zooms out. Lives above the
 * calendar because the page widens for the week's columns.
 */
export const useCalendarRange = () => {
  const [range, setRangeState] = useState(() => {
    const stored = localStorage.getItem(RANGE_KEY)
    return CALENDAR_RANGES.includes(stored) ? stored : 'month'
  })

  const setRange = useCallback(value => {
    if (!CALENDAR_RANGES.includes(value)) return
    setRangeState(value)
    localStorage.setItem(RANGE_KEY, value)
  }, [])

  return [range, setRange]
}
