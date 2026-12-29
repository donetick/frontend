import { Share } from '@capacitor/share'

import { apiClient } from './ApiClient'
import { copyText } from './Clipboard'

/**
 * The web origin a circle invite link should open on. Built from the API URL,
 * never from `window.location`: inside the native app that is the Capacitor
 * WebView (`https://localhost` / `capacitor://localhost`), which nobody else
 * can open.
 */
export const getInviteOrigin = (apiURL = apiClient.getApiURL()) => {
  const url = new URL(apiURL, window.location.origin)
  const origin =
    url.hostname === 'api.donetick.com'
      ? 'https://app.donetick.com'
      : `${url.origin}${url.pathname.replace(/\/api\/v1\/?$/, '')}`
  return origin.replace(/\/$/, '')
}

export const buildInviteLink = (inviteCode, apiURL) =>
  inviteCode
    ? `${getInviteOrigin(apiURL)}/circle/join?code=${encodeURIComponent(inviteCode)}`
    : ''

/**
 * Opens the native share sheet for an invite link, falling back to copying
 * the message and link where sharing is unavailable (desktop browsers) or fails.
 * Resolves to 'shared', 'copied', 'cancelled' or 'failed'.
 */
export const shareInviteLink = async ({ dialogTitle, text, title, url }) => {
  try {
    await Share.share({ title, text, url, dialogTitle })
    return 'shared'
  } catch (error) {
    if (error?.message?.toLowerCase().includes('cancel')) return 'cancelled'
    return (await copyText([text?.trim(), url].filter(Boolean).join('\n\n')))
      ? 'copied'
      : 'failed'
  }
}
