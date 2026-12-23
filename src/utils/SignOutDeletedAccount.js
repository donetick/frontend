import { apiClient } from './ApiClient'
import { hasValidAccessToken } from './TokenStorage'

/**
 * After an emailed link deleted an account, signs this browser out if it was
 * using that account. The link carries no identity, so the server is asked
 * whether the session here still belongs to someone: a different account keeps
 * its session, and so does one that could not be checked. If that turns out to
 * be the deleted account, its next request signs it out as usual.
 *
 * Resolves to whether someone is still signed in here.
 */
export const signOutDeletedAccount = async () => {
  if (!apiClient.getToken()) return false

  try {
    // Recovery is skipped because a 401 is an answer here, not a failure.
    const response = await apiClient.get('/users/profile', {
      skipAuthRecovery: true,
    })
    if (response.status !== 401) return true

    // An expired token is refused whoever it belongs to. Refreshing tells them
    // apart, since the server will not refresh a deleted account.
    if (!hasValidAccessToken()) {
      const refresh = await apiClient.refreshToken()
      if (refresh.success) return true
      if (refresh.status !== 401 && refresh.status !== 400) {
        return Boolean(apiClient.getToken())
      }
    }
  } catch {
    return true
  }

  await apiClient.handleLogout()
  return false
}
