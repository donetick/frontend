import { Capacitor } from '@capacitor/core'

import { captureException, track } from '../analytics'
import statusBarManager from './StatusBarManager'

export const NATIVE_PAYWALL_INVOKER = {
  ONBOARDING: 'onboarding',
  ACCOUNT_SETTINGS: 'account_settings',
  SETTINGS: 'settings',
}

export const isNativePurchasePlatform = () =>
  Capacitor.isNativePlatform() &&
  (Capacitor.getPlatform() === 'ios' || Capacitor.getPlatform() === 'android')

let configurationPromise = null
let nativeModulesPromise = null

// Wrap the Capacitor proxies in a plain object. Returning a proxy itself from
// a promise makes JavaScript probe `proxy.then`, which Capacitor interprets as
// a native plugin call.
const loadNativePaywallModules = () => {
  if (!nativeModulesPromise) {
    nativeModulesPromise = Promise.all([
      import('@revenuecat/purchases-capacitor'),
      import('@revenuecat/purchases-capacitor-ui'),
    ])
      .then(([{ Purchases }, { RevenueCatUI }]) => ({
        Purchases,
        RevenueCatUI,
      }))
      .catch(error => {
        nativeModulesPromise = null
        throw error
      })
  }

  return nativeModulesPromise
}

/** Configure RevenueCat once, or switch its identity when the signed-in user changes. */
const ensureRevenueCatConfigured = async appUserID => {
  if (!appUserID) throw new Error('A user ID is required to show the paywall')

  if (!configurationPromise) {
    configurationPromise = (async () => {
      const { Purchases } = await loadNativePaywallModules()
      const platform = Capacitor.getPlatform()
      const apiKey =
        platform === 'ios'
          ? import.meta.env.VITE_REACT_APP_REVENUECAT_API_KEY_IOS
          : import.meta.env.VITE_REACT_APP_REVENUECAT_API_KEY_ANDROID

      if (!apiKey) {
        throw new Error(`RevenueCat is not configured for ${platform}`)
      }

      const nextAppUserID = String(appUserID)
      const { isConfigured } = await Purchases.isConfigured()

      if (!isConfigured) {
        await Purchases.configure({ apiKey, appUserID: nextAppUserID })
        return
      }

      const { appUserID: currentAppUserID } = await Purchases.getAppUserID()
      if (currentAppUserID !== nextAppUserID) {
        await Purchases.logIn({ appUserID: nextAppUserID })
      }
    })()
  }

  const pendingConfiguration = configurationPromise
  try {
    await pendingConfiguration
  } finally {
    if (configurationPromise === pendingConfiguration) {
      configurationPromise = null
    }
  }
}

/** Warm the native SDK, UI module, and offering cache before the first click. */
export const prepareNativePaywall = async appUserID => {
  if (!isNativePurchasePlatform() || !appUserID) return

  await ensureRevenueCatConfigured(appUserID)
  const { Purchases } = await loadNativePaywallModules()
  await Purchases.getOfferings()
}

// The presentation currently in flight, if any. RevenueCat's Android plugin
// allows one at a time and rejects any other with "A paywall presentation is
// already in progress" until the first reports a result, so a double click or
// two gates firing for one action used to surface as a failed paywall.
let inFlight = null

// iOS does not block a second presentation, and one that is lost (presented
// while another native sheet was closing) never resolves. Holding every later
// request behind it would hide the paywall for the rest of the session, so on
// iOS only a burst is collapsed into one.
const IOS_DUPLICATE_WINDOW_MS = 2000

const shouldIgnoreRequest = () => {
  if (!inFlight) return false
  if (Capacitor.getPlatform() === 'android') return true
  return Date.now() - inFlight.startedAt < IOS_DUPLICATE_WINDOW_MS
}

// Plugin rejections carry a code ("PAYWALL_ERROR", a store error) and a
// message; both are SDK text, not user content. Capped, and stripped of the
// characters the analytics sanitizer rejects, so the event is never dropped.
const describeError = error => ({
  error_code: String(error?.code ?? error?.name ?? 'unknown').slice(0, 60),
  error_message: String(error?.message ?? error ?? '')
    .replace(/[?&=]/g, ' ')
    .slice(0, 160),
})

/** Present RevenueCat on iOS/Android and report the outcome with its source. */
export const presentNativePaywall = async ({ appUserID, invoker }) => {
  if (!isNativePurchasePlatform()) return null

  const paywallInvoker = invoker ?? 'unknown'
  if (shouldIgnoreRequest()) {
    track('paywall_request_ignored', {
      invoker: paywallInvoker,
      reason: 'already_presenting',
    })
    return inFlight.promise
  }

  const promise = runPresentation(appUserID, paywallInvoker)
  const current = { promise, startedAt: Date.now() }
  inFlight = current
  try {
    return await promise
  } finally {
    if (inFlight === current) inFlight = null
  }
}

const runPresentation = async (appUserID, paywallInvoker) => {
  track('paywall_shown', {
    provider: 'revenuecat',
    invoker: paywallInvoker,
  })

  try {
    // Never return a Capacitor plugin proxy from an async function. Promise
    // resolution probes returned values for `.then`; Capacitor interprets that
    // probe as a native `Purchases.then()` call and the flow stops before the
    // paywall is presented.
    await ensureRevenueCatConfigured(appUserID)
    const { Purchases, RevenueCatUI } = await loadNativePaywallModules()
    const { current: offering } = await Purchases.getOfferings()

    let result
    try {
      ;({ result } = await RevenueCatUI.presentPaywall({
        ...(offering ? { offering } : {}),
        customVariables: { paywall_invoker: paywallInvoker },
      }))
    } finally {
      // The paywall is a full-screen native view controller on iOS, so
      // dismissing it can leave the WebView laid out under the status bar —
      // same as SFSafariViewController. See
      // StatusBarManager.restoreAfterNativeOverlayDismissal.
      void statusBarManager.restoreAfterNativeOverlayDismissal()
    }
    track('paywall_result', { invoker: paywallInvoker, result })
    return result
  } catch (error) {
    track('paywall_result', {
      invoker: paywallInvoker,
      result: 'ERROR',
      ...describeError(error),
    })
    captureException(
      error instanceof Error
        ? error
        : new Error(describeError(error).error_message),
      { source: 'paywall' },
    )
    throw error
  }
}
