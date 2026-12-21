import { getAppVersion, getDeviceContext } from '../utils/DeviceInfo'
import { isOfficialDonetickInstance } from '../utils/FeatureToggle'
import {
  clearAnonymousIdentity,
  getStoredConsent,
  resolveEffectiveConsent,
  resolveIdentity,
  setStoredConsent,
} from './consent'
import {
  sanitizeErrorProperties,
  sanitizeEventProperties,
} from './eventSchemas'
import { getClient, getClientSync, isConfigured } from './posthogClient'

const state = {
  initialized: false,
  initializing: null,
  deploymentType: null, // 'cloud' | 'self_hosted'
  consent: { analytics: 'unknown', crash: 'unknown' },
  distinctId: null,
  common: { is_plus_account: false, circle_member_count: 0 },
}

const resolveDeploymentType = async () => {
  const isCloud = await isOfficialDonetickInstance().catch(() => false)
  return isCloud ? 'cloud' : 'self_hosted'
}

const attachBaseProperties = async posthog => {
  const [appVersion, device] = await Promise.all([
    getAppVersion(),
    getDeviceContext(),
  ])
  posthog.register({
    deployment_type: state.deploymentType,
    app_version: appVersion,
    platform:
      typeof window !== 'undefined' && window.Capacitor
        ? window.Capacitor.getPlatform()
        : 'web',
    os: device.osVersion,
  })
}

const startPosthog = async () => {
  const posthog = await getClient()
  if (!posthog) return null

  if (state.deploymentType === 'cloud') {
    // Cloud stays on posthog-js's own anonymous id until identify(userId).
    // Calling identify() here with a random id would mark the install as an
    // *identified* person, and posthog-js only merges anonymous persons into
    // the real user: everything sent before login (onboarding, signup) would
    // be stranded on a person that never joins the account.
    state.distinctId = posthog.get_distinct_id()
  } else {
    const { distinctId } = await resolveIdentity({
      deploymentType: state.deploymentType,
      userId: null,
    })
    state.distinctId = distinctId
    posthog.identify(distinctId)
  }
  posthog.opt_in_capturing()
  await attachBaseProperties(posthog)
  return posthog
}

/**
 * Reads stored consent, resolves cloud/self-hosted, and starts PostHog only
 * if the *effective* analytics consent allows it. Safe to call multiple
 * times; only does real work once.
 */
export const initialize = async () => {
  if (state.initializing) return state.initializing
  state.initializing = (async () => {
    state.deploymentType = await resolveDeploymentType()

    const [storedAnalytics, storedCrash] = await Promise.all([
      getStoredConsent('analytics'),
      getStoredConsent('crash'),
    ])
    state.consent.analytics = storedAnalytics
    state.consent.crash = storedCrash

    const effectiveAnalytics = resolveEffectiveConsent(
      storedAnalytics,
      state.deploymentType,
    )

    if (isConfigured() && effectiveAnalytics === 'enabled') {
      await startPosthog()
    }

    state.initialized = true
    flushPending()
  })()
  return state.initializing
}

/** Cloud only meaningfully identifies with the real user id; self-hosted
 * never sends anything derived from user identity. */
export const identify = async userId => {
  if (!state.initialized) await initialize()
  if (state.deploymentType !== 'cloud' || !userId) return

  const posthog = getClientSync()
  if (!posthog) return

  state.distinctId = String(userId)
  posthog.identify(state.distinctId)
}

/** Kept fresh from the app's own data layer (react-query), not re-fetched by
 * this module — see useAnalyticsIdentity. Refreshed as super-properties so
 * every subsequent event carries the latest cohort values without needing to
 * be passed at every call site. */
export const updateCommonProperties = ({
  circle_member_count,
  is_plus_account,
} = {}) => {
  if (typeof is_plus_account === 'boolean') {
    state.common.is_plus_account = is_plus_account
  }
  if (typeof circle_member_count === 'number') {
    state.common.circle_member_count = circle_member_count
  }

  const posthog = getClientSync()
  if (!posthog) return
  posthog.register({ ...state.common })
}

const canSend = kind =>
  state.initialized &&
  isConfigured() &&
  resolveEffectiveConsent(state.consent[kind], state.deploymentType) ===
    'enabled'

// Events tracked while initialize() is still resolving consent and the
// deployment type. Without this, anything fired on first render (the first
// onboarding screen, a cold-start deep link) is silently lost.
const MAX_PENDING = 50
let pending = []

const capture = (eventName, properties, timestamp) => {
  if (!canSend('analytics')) return
  const posthog = getClientSync()
  if (!posthog) return

  const sanitized = sanitizeEventProperties(eventName, {
    ...state.common,
    ...properties,
  })
  if (!sanitized) return

  posthog.capture(eventName, sanitized, timestamp ? { timestamp } : undefined)
}

const flushPending = () => {
  const queued = pending
  pending = []
  // capture() re-checks consent, so a self-hosted user who never opted in
  // drops the backlog here rather than sending it.
  queued.forEach(({ eventName, properties, timestamp }) =>
    capture(eventName, properties, timestamp),
  )
}

export const track = (eventName, properties = {}) => {
  if (!state.initialized) {
    if (pending.length < MAX_PENDING) {
      pending.push({ eventName, properties, timestamp: new Date() })
    }
    return
  }
  capture(eventName, properties)
}

/**
 * Detaches this device from the signed-out user, so the next person to sign
 * up here starts anonymous and merges into their own account, not the last
 * one. Cloud only: self-hosted never identifies by user.
 */
export const resetIdentity = async () => {
  if (state.deploymentType !== 'cloud') return
  const posthog = getClientSync()
  if (!posthog) return
  // reset() also drops super-properties, so the base ones go back on.
  posthog.reset()
  state.distinctId = posthog.get_distinct_id()
  state.common = { is_plus_account: false, circle_member_count: 0 }
  await attachBaseProperties(posthog)
  posthog.register({ ...state.common })
}

/**
 * Frontend crashes only. Uses captureException (not capture) so these land
 * on PostHog's Error Tracking page with a genuine message + stack trace —
 * that text is NOT filtered by the sanitized allowlist below, since it comes
 * from the exception object itself, not from `properties`.
 */
export const captureException = (error, properties = {}) => {
  if (!canSend('crash')) return
  const posthog = getClientSync()
  if (!posthog) return

  const sanitized = sanitizeErrorProperties('frontend_error', properties)
  if (!sanitized) return

  posthog.captureException(error, sanitized)
}

let globalHandlersInstalled = false

/** Reports uncaught exceptions and unhandled promise rejections to
 * PostHog's Error Tracking, gated by crash consent.
 * Complements, doesn't overlap with, src/views/Error.jsx: that's a React
 * Router error-boundary screen for render/loader errors, which React catches
 * before they ever reach window.onerror — a different class of failure, with
 * its own user-initiated "Report this problem" flow via ErrorReportService.
 * These listeners only see what bypasses React's boundaries entirely (event
 * handlers, timers, unhandled promise rejections). Safe to call multiple
 * times; only installs once. */
export const installGlobalErrorHandlers = () => {
  if (globalHandlersInstalled || typeof window === 'undefined') return
  globalHandlersInstalled = true

  window.addEventListener('error', event => {
    const error =
      event?.error instanceof Error
        ? event.error
        : new Error(event?.message || 'Unknown window error')
    captureException(error, { source: 'window_error' })
  })

  window.addEventListener('unhandledrejection', event => {
    const reason = event?.reason
    const error = reason instanceof Error ? reason : new Error(String(reason))
    captureException(error, { source: 'unhandled_rejection' })
  })
}

/**
 * kind: 'analytics' | 'crash'. Enabling analytics (re-)initializes PostHog
 * if needed and sends analytics_enabled; enabling crash-only never talks to
 * PostHog by itself (it only unlocks captureException once something crashes).
 * Disabling never sends an event and clears identity/queued data.
 */
export const setConsent = async (kind, value, { source } = {}) => {
  if (!state.initialized) await initialize()

  state.consent[kind] = value
  await setStoredConsent(kind, value)

  if (value === 'disabled') {
    const posthog = getClientSync()
    if (posthog) {
      posthog.opt_out_capturing()
      posthog.reset()
    }
    if (kind === 'analytics' && state.consent.crash !== 'enabled') {
      await clearAnonymousIdentity()
    }
    return
  }

  // value === 'enabled'
  if (kind === 'analytics') {
    if (isConfigured()) {
      await startPosthog()
      track('analytics_enabled', { source: source || 'settings' })
    }
  } else if (kind === 'crash') {
    // Crash reporting alone doesn't need PostHog started with the analytics
    // super-properties path, but it does need a live client + identity to
    // send captureException() calls through.
    if (isConfigured() && !getClientSync()) {
      await startPosthog()
    }
  }
}

export const getConsent = kind =>
  resolveEffectiveConsent(state.consent[kind], state.deploymentType)

export const getRawConsent = kind => state.consent[kind]

export const getDeploymentType = () => state.deploymentType

export const shutdown = () => {
  const posthog = getClientSync()
  if (posthog) {
    posthog.opt_out_capturing()
    posthog.reset()
  }
  state.initialized = false
  state.initializing = null
}
