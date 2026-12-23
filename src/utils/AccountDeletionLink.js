import { appPathname } from './BasePath'

export const ACCOUNT_DELETION_PATH = '/account/delete'

export const isAccountDeletionPage = () =>
  appPathname().replace(/\/+$/, '') === ACCOUNT_DELETION_PATH

// Whoever holds this token can delete the account, so it lives in this
// variable only: never in storage, logs or the address bar.
let deletionToken = ''

/**
 * Moves the token from an emailed `/account/delete#token=…` link into memory.
 *
 * main.jsx calls this before the app loads, because PostHog and crash reports
 * both record the full URL (PostHog keeps the first one in localStorage).
 */
export const captureDeletionToken = () => {
  if (!isAccountDeletionPage() || !window.location.hash) return false

  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname + window.location.search,
  )
  if (!token) return false
  deletionToken = token
  return true
}

export const getDeletionToken = () => deletionToken

export const clearDeletionToken = () => {
  deletionToken = ''
}
