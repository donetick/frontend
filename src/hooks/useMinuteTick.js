import { useEffect, useState } from 'react'

const MINUTE_MS = 60 * 1000

/**
 * A counter that moves every minute and whenever the app returns to the
 * foreground, for views that show text relative to the current time.
 */
export const useMinuteTick = () => {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'hidden') setTick(value => value + 1)
    }
    const interval = setInterval(refresh, MINUTE_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return tick
}
