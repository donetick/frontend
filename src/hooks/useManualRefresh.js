import { useEffect, useRef } from 'react'

import { registerRefresher } from '../utils/SyncNow'

/**
 * Reloads a screen that fetches outside of React Query when the user pulls to
 * refresh or taps "Sync Now". Return a promise to keep the spinner up for it.
 */
export const useManualRefresh = refresh => {
  const latest = useRef(refresh)

  useEffect(() => {
    latest.current = refresh
  })

  useEffect(() => registerRefresher(() => latest.current()), [])
}
