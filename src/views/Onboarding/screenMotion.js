import './screenMotion.css'

import { useCallback } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'

const TRAVEL_PX = 32

const root = document.documentElement
let isWaiting = false
let latest = null

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Which way the next screen comes in: `enter()` reads these. Without a
 * direction it rises, for screens reached from outside setup.
 */
const setTravel = direction => {
  if (!direction) {
    root.style.removeProperty('--screen-enter-x')
    root.style.removeProperty('--screen-enter-y')
    return
  }
  const isRtl = root.dir === 'rtl'
  const sign = (direction === 'back' ? -1 : 1) * (isRtl ? -1 : 1)
  root.style.setProperty('--screen-enter-x', `${sign * TRAVEL_PX}px`)
  root.style.setProperty('--screen-enter-y', '0px')
}

/** For leaving setup, so whatever is shown on the way back rises again. */
export const clearTravel = () => setTravel(null)

const scrollToTop = () =>
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' })

/**
 * Swaps one setup screen for the next: the old one slides off as the new one
 * comes in from the other side. `update` does the swap. Where the browser has
 * no view transitions the old screen simply goes, and the new one still comes
 * in from the right side.
 */
export const moveScreen = (update, { back = false } = {}) => {
  // A second tap, before the first has taken the old screen away.
  if (isWaiting) return
  setTravel(back ? 'back' : 'forward')

  if (!document.startViewTransition || prefersReducedMotion()) {
    update()
    scrollToTop()
    return
  }

  isWaiting = true
  root.dataset.screenMove = 'leaving'
  const transition = document.startViewTransition(async () => {
    try {
      flushSync(update)
      // The router commits a navigation a few microtasks later.
      await new Promise(resolve => setTimeout(resolve, 0))
      scrollToTop()
    } finally {
      isWaiting = false
      root.dataset.screenMove = 'arriving'
    }
  })
  latest = transition
  // Rejects when it is skipped, such as in a hidden tab. The swap still ran.
  transition.ready.catch(() => {})
  transition.finished
    .catch(error => console.error('Screen change failed', error))
    .finally(() => {
      if (latest === transition) delete root.dataset.screenMove
    })
}

/** `navigate`, moving from one setup screen to another. */
export const useScreenNavigate = () => {
  const navigate = useNavigate()
  return useCallback(
    (to, { back, ...options } = {}) =>
      moveScreen(() => navigate(to, { ...options, flushSync: true }), { back }),
    [navigate],
  )
}
