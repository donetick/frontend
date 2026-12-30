import { Capacitor } from '@capacitor/core'
import { useTranslation } from 'react-i18next'

import {
  useDeviceTokens,
  useNotificationPreferences,
  useUserProfile,
} from '../../../queries/UserQueries'

// A schedule alone says nothing about permissions or actual delivery.
// Device and event settings belong only to the signed-in user.
const ReminderDelivery = ({ adaptive = false, assignedTo, templates }) => {
  const { t } = useTranslation('chores')
  const { data: profile } = useUserProfile()
  const mine = !!profile && assignedTo === profile.id
  const native = Capacitor.isNativePlatform()
  const target = Number(profile?.notification_target?.type)
  const { data: devices, error } = useDeviceTokens({
    enabled: mine && !native && !target,
    staleTime: 60000,
  })
  const { data: preferences } = useNotificationPreferences({ enabled: mine })
  if (!profile || (!adaptive && !templates.length)) return null
  if (!mine) return t('remind.assigneeSettings')
  if (adaptive && preferences?.effective?.pre_due === false)
    return t('taskPage.reminders.preDueMuted')
  const muted = templates.some(({ value }) => {
    const event = value < 0 ? 'pre_due' : value > 0 ? 'overdue_followup' : 'due'
    return preferences?.effective?.[event] === false
  })
  if (muted) return t('remind.muted')
  if (target) return t('remind.integration')
  if (native || error || !Array.isArray(devices))
    return t('remind.checkSettings')
  return devices.length
    ? t('remind.registered', { count: devices.length })
    : t('remind.noDevice')
}

export default ReminderDelivery
