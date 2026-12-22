import Cookies from 'js-cookie'

import { track } from '../analytics'
import { GetUserProfile } from './Fetcher'
import { getPendingInvite, joinCirclePath } from './PendingInvite'

// Social and OIDC sign-in create the account on first use, and the API does
// not say whether it just did. An account this young was made by this sign-in.
const FRESH_ACCOUNT_WINDOW_MS = 10 * 60 * 1000

export const isFreshAccount = (profile, now = Date.now()) => {
  const createdAt = Date.parse(profile?.created_at ?? '')
  // Go's zero time parses as year 1: treat it, and anything unparsable, as an
  // existing account so nobody is sent back through onboarding by mistake.
  if (!Number.isFinite(createdAt) || createdAt <= 0) return false
  const age = now - createdAt
  return age >= -60 * 1000 && age <= FRESH_ACCOUNT_WINDOW_MS
}

/**
 * Where a brand-new account goes next. Someone who signed up from a circle
 * invite is joining an existing circle, so the join comes first; everyone else
 * gets the post-signup steps (heard-about or privacy, then circle setup).
 */
export const pathAfterSignup = () => {
  const pendingInvite = getPendingInvite()
  if (pendingInvite) return joinCirclePath(pendingInvite)
  return '/heard-about'
}

/** Where a returning user goes: the deep link they were headed to, or home. */
export const pathAfterLogin = () => {
  const redirectUrl = Cookies.get('ca_redirect')
  if (redirectUrl && redirectUrl !== '/') {
    Cookies.remove('ca_redirect')
    return redirectUrl
  }
  return '/'
}

export const trackSignupCompleted = method =>
  track('signup_completed', { method })

/**
 * After a provider sign-in has stored a session: send a first-time account
 * through the same steps as an email signup, and everyone else on their way.
 */
export const pathAfterProviderAuth = async method => {
  try {
    const response = await GetUserProfile()
    if (response.ok) {
      const { res: profile } = await response.json()
      if (isFreshAccount(profile)) {
        trackSignupCompleted(method)
        return pathAfterSignup()
      }
    }
  } catch {
    // Profile unavailable: fall through to the returning-user path, which is
    // where every provider sign-in went before this check existed.
  }
  return pathAfterLogin()
}
