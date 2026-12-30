import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'

import { registerPushNotifications } from '../CapacitorListener'

// Set once onboarding has asked, so the task list doesn't ask again moments
// later. Not stored: the next launch may.
let askedThisSession = false

export const markNotificationsAsked = () => {
  askedThisSession = true
}

export const wasAskedForNotifications = () => askedThisSession

/** True where the phone already allows them, as older Androids do by default. */
export const hasNotificationPermission = async () => {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { display } = await LocalNotifications.checkPermissions()
    return display === 'granted'
  } catch {
    return false
  }
}

/**
 * Shows the phone's permission popup if it still has to, and remembers the
 * answer. Resolves to whether notifications are allowed.
 */
export const requestNotificationPermission = async () => {
  let granted = false
  try {
    const { display } = await LocalNotifications.requestPermissions()
    granted = display === 'granted'
    // `force` owns the push preference key: it writes the opt-in and clears it
    // again if the push prompt itself is denied. `display` only covers local
    // notifications, so that key must not be written from here.
    if (granted) await registerPushNotifications({ force: true })
  } catch (error) {
    console.error('Error setting up notifications:', error)
  }
  await Preferences.set({
    key: 'notificationPreferences',
    value: JSON.stringify({ optOut: false, ...(granted && { granted }) }),
  })
  return granted
}
