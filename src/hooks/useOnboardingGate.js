import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { getJoinRequest } from '../utils/JoinRequest'
import { hasSeenOnboarding, isNativeApp } from '../utils/Onboarding'
import { setPendingInvite } from '../utils/PendingInvite'

// Routes a first-run user may legitimately be on without having gone through
// onboarding: the flow itself, deep-link auth callbacks, and the legal pages
// linked from it.
const ALLOWED_PATHS = [
  '/onboarding',
  '/get-started',
  '/login/settings',
  '/privacy',
  '/terms',
  // An invite link is a legitimate first launch: the join view explains itself
  // and routes to sign-in, so onboarding must not swallow the code.
  '/circle/join',
]

const isAllowed = pathname =>
  ALLOWED_PATHS.includes(pathname) || pathname.startsWith('/auth/')

// Where the app opens by default. Any other URL was asked for on purpose.
const LAUNCH_PATHS = ['/', '/home', '/chores']

/**
 * Sends first-launch native users to the onboarding flow, and someone who
 * closed the app while waiting to be let into a circle back to that screen
 * rather than to an empty task list. Runs on every
 * navigation because an expired session hard-redirects to /login through
 * `window.location`, which remounts the app.
 */
const useOnboardingGate = () => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const isRedirecting =
    isNativeApp() &&
    !hasSeenOnboarding() &&
    !localStorage.getItem('token') &&
    !isAllowed(pathname)

  // Decided once per launch, so the app is never pulled out from under someone
  // who is already using it.
  const [isResumingJoin, setIsResumingJoin] = useState(
    () =>
      LAUNCH_PATHS.includes(pathname) &&
      Boolean(localStorage.getItem('token')) &&
      Boolean(getJoinRequest()),
  )

  useEffect(() => {
    if (!isResumingJoin) return
    navigate('/circle-waiting', { replace: true })
    setIsResumingJoin(false)
  }, [isResumingJoin, navigate])

  useEffect(() => {
    if (!isRedirecting) return

    if (pathname === '/circle/join') {
      setPendingInvite(new URLSearchParams(search).get('code'))
    }

    navigate('/onboarding', { replace: true })
  }, [isRedirecting, pathname, search, navigate])

  return isRedirecting || isResumingJoin
}

export default useOnboardingGate
