import { isNativePurchasePlatform } from './NativePaywall'
import { isNativeApp } from './Onboarding'

/**
 * Shared state for the signup → first chore → offer funnel.
 *
 * Kept out of utils/Onboarding.js because that module is about the native
 * first-run gate (has the intro been seen), while this is about a single
 * account's trip through the flow, native or web.
 */

const FIRST_CHORE_KEY = 'onboardingFirstChoreAddedAt'
const FLOW_KEY = 'onboardingFlow'

/**
 * 'native' when the full native flow is running, 'web' for the short browser
 * flow. Stored at the start of the flow rather than derived at each step: a
 * native build with no purchase platform runs the web flow, and every event in
 * one user's funnel has to carry the same value or the funnel won't join up.
 */
export const resolveOnboardingFlow = () => (isNativeApp() ? 'native' : 'web')

export const setOnboardingFlow = flow => {
  try {
    localStorage.setItem(FLOW_KEY, flow)
  } catch {
    // ignore, getOnboardingFlow falls back to detection
  }
}

export const getOnboardingFlow = () => {
  try {
    return localStorage.getItem(FLOW_KEY) || resolveOnboardingFlow()
  } catch {
    return resolveOnboardingFlow()
  }
}

export const markFirstChoreAdded = () => {
  try {
    localStorage.setItem(FIRST_CHORE_KEY, new Date().toISOString())
  } catch {
    // ignore, worst case onboarding_completed under-reports the step
  }
}

export const hasAddedFirstChore = () => {
  try {
    return Boolean(localStorage.getItem(FIRST_CHORE_KEY))
  } catch {
    return false
  }
}

/** Clears per-account funnel state so a second signup on the same device
 * starts clean. Called on logout alongside the rest of the local session. */
export const resetOnboardingFunnel = () => {
  try {
    localStorage.removeItem(FIRST_CHORE_KEY)
    localStorage.removeItem(FLOW_KEY)
  } catch {
    // ignore
  }
}

/**
 * Whether this build can actually take money, and through which provider.
 *
 * Native iOS/Android sell through RevenueCat. The browser sells through the
 * Stripe Checkout session the backend mints at /payments/create-subscription.
 * Both only exist on the official donetick.com service — a self-hosted server
 * has no Stripe account and no store products, so it must never be shown an
 * offer it cannot honour.
 *
 * Returns 'revenuecat' | 'stripe' | 'none'.
 */
export const resolvePurchaseProvider = async () => {
  const { isOfficialDonetickInstance } = await import('./FeatureToggle')
  const isOfficial = await isOfficialDonetickInstance().catch(() => false)
  if (!isOfficial) return 'none'
  return isNativePurchasePlatform() ? 'revenuecat' : 'stripe'
}
