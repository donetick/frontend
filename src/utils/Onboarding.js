import { Capacitor } from '@capacitor/core'

// First-run onboarding is a native-app-only flow. On the web the user already
// chose to visit a URL, so we drop them straight on the auth screens.
const STORAGE_KEY = 'onboardingCompletedAt'

// Every full-screen step before and after signup. The app shell (nav bar,
// bottom bar, quick add) stays off these, so add new steps here.
export const ONBOARDING_ROUTES = [
  '/onboarding',
  '/get-started',
  '/heard-about',
  '/circle-setup',
  '/circle-waiting',
  '/starter',
  '/circle-invite',
  '/bridge-intro',
  '/ready',
]

export const isNativeApp = () => {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export const hasSeenOnboarding = () => {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEY))
  } catch {
    // Private-mode / storage-disabled webviews: never trap the user in a loop.
    return true
  }
}

export const markOnboardingSeen = () => {
  try {
    localStorage.setItem(STORAGE_KEY, new Date().toISOString())
  } catch {
    // ignore, worst case the flow is shown once more
  }
}

export const resetOnboarding = () => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

const ACQUISITION_SOURCE_KEY = 'acquisitionSource'

/**
 * Stashes the "where'd you hear about us" answer locally for now. No
 * analytics pipeline is wired up yet — this is the single place that'll
 * change once there is one, so the survey screen itself never has to.
 */
export const recordAcquisitionSource = source => {
  try {
    localStorage.setItem(ACQUISITION_SOURCE_KEY, source)
  } catch {
    // ignore, this is best-effort telemetry
  }
}

/**
 * Wires the self-hosted privacy opt-ins into the real analytics module.
 * Analytics and crash reports are independent consent axes — a user can opt
 * into one without the other, matching the two separate switches shown on
 * this screen. Both default to disabled; this only ever runs once the user
 * has made an explicit choice.
 */
export const recordPrivacyPreferences = async ({ analytics, crashReports }) => {
  const { setConsent } = await import('../analytics')
  await setConsent('analytics', analytics ? 'enabled' : 'disabled', {
    source: 'onboarding',
  })
  await setConsent('crash', crashReports ? 'enabled' : 'disabled', {
    source: 'onboarding',
  })
}

export const haptic = async (kind = 'light') => {
  if (!isNativeApp()) return
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics')
    await Haptics.impact({
      style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
    })
  } catch {
    // no haptics on this platform
  }
}
