import { Capacitor } from '@capacitor/core'
import { Device } from '@capacitor/device'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import { PushNotifications } from '@capacitor/push-notifications'
import { Android, Apple, LockOutlined, SendRounded } from '@mui/icons-material'
import {
  Box,
  Button,
  Chip,
  FormControl,
  FormHelperText,
  FormLabel,
  Option,
  Select,
  Switch,
  Typography,
} from '@mui/joy'
import { useQuery } from '@tanstack/react-query'
import PropTypes from 'prop-types'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  registerPushNotifications,
  unregisterPushNotifications,
} from '../../CapacitorListener'
import { useLocalization } from '../../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { useResource } from '../../queries/ResourceQueries'
import {
  useDeviceTokens,
  useNotificationPreferences,
  useUserProfile,
} from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { getAppVersion, getStableDeviceId } from '../../utils/DeviceInfo'
import { isOfficialDonetickInstance } from '../../utils/FeatureToggle'
import {
  UnregisterDeviceToken,
  UpdateNotificationPreferences,
} from '../../utils/Fetcher'
import { digestTime } from './notificationSummary'
import SettingsDisclosure from './SettingsDisclosure'
import SettingsLayout from './SettingsLayout'
import SettingsLinks from './SettingsLinks'
import SettingsRow, { SettingsRows } from './SettingsRow'
import { SettingsGroup } from './SettingsSection'

const freeProfiles = new Set(['quiet', 'just_in_time'])
const freeEvents = new Set([
  'due',
  'on_assignment',
  'on_pending_approval',
  'on_redemption_request',
])
const profiles = {
  balanced: 'profileBalanced',
  planner: 'profilePlanner',
  just_in_time: 'profileJustInTime',
  persistent: 'profilePersistent',
  quiet: 'profileQuiet',
  custom: 'profileCustom',
}
// Adding an event type means adding it to the group it belongs to, and nowhere
// else: the toggle list, the `events` label map and the profile summary line
// are all derived from this.
const taskGroups = [
  {
    label: 'taskReminders',
    events: [
      ['on_assignment', 'eventOnAssignment'],
      ['pre_due', 'eventPreDue'],
      ['due', 'eventDue'],
      // Only ever gates after-due reminders the user added to a task directly
      // (the backend has no standalone recurring overdue job) -- any priority.
      ['overdue_followup', 'eventOverdueFollowup'],
    ],
  },
  {
    label: 'approvals',
    events: [
      ['on_pending_approval', 'eventOnPendingApproval'],
      ['on_redemption_request', 'eventOnRedemptionRequest'],
    ],
  },
]
const summaries = [
  ['daily_digest', 'eventDailyDigest'],
  ['weekly_digest', 'eventWeeklyDigest'],
]
const events = Object.fromEntries([
  ...summaries,
  ...taskGroups.flatMap(group => group.events),
])

const ToggleRow = ({ checked, disabled, hint, locked, onChange, title }) => {
  const id = useId()
  const { t } = useTranslation('settings')
  return (
    <SettingsRow
      title={title}
      hint={hint}
      id={id}
      htmlFor={id + '-switch'}
      badge={
        locked && (
          <Chip
            size='sm'
            variant='soft'
            startDecorator={<LockOutlined />}
            id={id + '-plus'}
          >
            {t('accountSettings.plus')}
          </Chip>
        )
      }
    >
      <Switch
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        color={checked ? 'primary' : 'neutral'}
        slotProps={{
          input: {
            id: id + '-switch',
            'aria-labelledby': locked ? id + ' ' + id + '-plus' : id,
            'aria-describedby': hint ? id + '-hint' : undefined,
          },
        }}
      />
    </SettingsRow>
  )
}
ToggleRow.propTypes = {
  checked: PropTypes.bool.isRequired,
  disabled: PropTypes.bool,
  hint: PropTypes.string,
  locked: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  title: PropTypes.string.isRequired,
}

const readPreference = async key => {
  const { value } = await Preferences.get({ key })
  return value ? JSON.parse(value) : {}
}

const NotificationSetting = () => {
  const { i18n, t } = useTranslation('settings')
  const { fmt } = useLocalization()
  const { isPlanKnown, isPlus, showPaywall } = usePaywall()
  const { showError, showSuccess, showWarning } = useNotification()
  const { data: deviceTokens, refetch: refetchDevices } = useDeviceTokens()
  const {
    data: notificationPreference,
    refetch: refetchNotificationPreference,
  } = useNotificationPreferences()
  const native = Capacitor.isNativePlatform()
  const { data: userProfile } = useUserProfile()
  const { data: resource } = useResource()
  const { data: official } = useQuery({
    queryKey: ['settings', 'cloud-instance'],
    queryFn: isOfficialDonetickInstance,
    staleTime: 5 * 60 * 1000,
  })
  // A self-hosted server can also deliver push via Bridge.
  const supportsPush = official || resource?.bridge_enabled
  const [local, setLocal] = useState({ granted: false })
  const [currentDevice, setCurrentDevice] = useState(null)
  const [savingPreference, setSavingPreference] = useState(false)
  const [deviceBusy, setDeviceBusy] = useState(false)
  const [removingDevice, setRemovingDevice] = useState(null)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    readPreference('notificationPreferences')
      .then(value => setLocal(previous => ({ ...previous, ...value })))
      .catch(console.error)
    if (native) {
      // Must be the same helper the registration path uses, or "this
      // device" never matches a row in the registered list.
      Promise.all([Device.getInfo(), getStableDeviceId(), getAppVersion()])
        .then(([info, id, appVersion]) => {
          setCurrentDevice({
            id,
            model: info.model,
            platform: Capacitor.getPlatform(),
            appVersion,
          })
        })
        .catch(console.error)
    }
  }, [native])

  useEffect(() => {
    const registered = () => {
      refetchDevices()
      showSuccess({ message: t('notifications.deviceRegistered') })
    }
    const failed = event => {
      const { error, status } = event.detail || {}
      showWarning({
        title: t(
          status === 409
            ? 'notifications.deviceLimitTitle'
            : 'notifications.registrationFailedTitle',
        ),
        message:
          status === 409
            ? t('notifications.deviceLimitMessage')
            : error || t('notifications.registrationFailedMessage'),
      })
    }
    window.addEventListener('deviceTokenRegistered', registered)
    window.addEventListener('deviceTokenRegistrationFailed', failed)
    return () => {
      window.removeEventListener('deviceTokenRegistered', registered)
      window.removeEventListener('deviceTokenRegistrationFailed', failed)
    }
  }, [refetchDevices, showSuccess, showWarning, t])

  const profile = notificationPreference?.profile ?? 'balanced'
  const effective = notificationPreference?.effective
  const overrideCount = Object.keys(
    notificationPreference?.overrides ?? {},
  ).length
  const digestOn = summaries.some(([eventType]) => effective?.[eventType])
  const digestHourLabel = hour => digestTime(hour, fmt)
  const noDelivery =
    digestOn &&
    userProfile &&
    !Number(userProfile.notification_target?.type) &&
    deviceTokens?.length === 0 &&
    official !== undefined
  // Profiles differ in ways a single helper line can't convey, so say what the
  // current mix actually turns on instead of describing the concept.
  const enabledSummary = () => {
    if (!effective) return t('notifications.profileSummaryLoading')
    const enabled = Object.keys(events)
      .filter(eventType => effective[eventType])
      .map(eventType => t(`notifications.${events[eventType]}Short`))
    if (enabled.length === 0) return t('notifications.profileSummaryMuted')
    const list =
      typeof Intl.ListFormat === 'function'
        ? new Intl.ListFormat(i18n.language, {
            style: 'long',
            type: 'conjunction',
          }).format(enabled)
        : enabled.join(', ')
    return digestOn
      ? t('notifications.profileSummaryWithDigest', {
          list,
          time: digestHourLabel(notificationPreference.digestHour ?? 8),
        })
      : t('notifications.profileSummary', { list })
  }

  const updateLocal = async changes => {
    const next = { ...local, ...changes }
    await Preferences.set({
      key: 'notificationPreferences',
      value: JSON.stringify(next),
    })
    setLocal(next)
  }

  const enablePush = async () => {
    if (
      (deviceTokens?.length ?? 0) >= 5 &&
      !deviceTokens?.some(device => device.deviceId === currentDevice?.id)
    ) {
      showWarning({
        title: t('notifications.deviceLimitTitle'),
        message: t('notifications.deviceLimitMessage'),
      })
      return false
    }
    const permission = await PushNotifications.requestPermissions()
    if (permission.receive !== 'granted') {
      showWarning({
        title: t('notifications.permissionRequiredTitle'),
        message: t('notifications.permissionRequiredMessage'),
      })
      return false
    }
    // force: explicit opt-in must reach the server even if a stale local
    // registration record still matches the current token.
    await registerPushNotifications({ force: true })
    await Preferences.set({
      key: 'pushNotificationPreferences',
      value: JSON.stringify({ granted: true }),
    })
    return true
  }

  const disablePush = async () => {
    // Stop server delivery to this device as well as saving the local preference.
    if (deviceTokens?.some(device => device.deviceId === currentDevice?.id)) {
      // unregisterPushNotifications also halts the native registration
      // state machine, not just the server row — a direct
      // UnregisterDeviceToken call here left the retry/registration
      // listeners live and the device re-registered itself shortly after.
      const removed = await unregisterPushNotifications()
      if (!removed) throw new Error('Unable to unregister device')
      await refetchDevices()
    }
    await Preferences.set({
      key: 'pushNotificationPreferences',
      value: JSON.stringify({ granted: false }),
    })
  }

  const retryPush = async () => {
    setDeviceBusy(true)
    try {
      await enablePush()
    } catch {
      showError({ message: t('notifications.registerDeviceFailed') })
    } finally {
      setDeviceBusy(false)
    }
  }

  // If push is declined or fails, local reminders can still work.
  const toggleNotifications = async () => {
    setDeviceBusy(true)
    try {
      if (local.granted) {
        if (supportsPush || registered) await disablePush()
        await updateLocal({ granted: false })
        return
      }
      const permission = await LocalNotifications.requestPermissions()
      if (permission.display !== 'granted') {
        showWarning({
          title: t('notifications.permissionDeniedTitle'),
          message: t('notifications.permissionDeniedMessage'),
        })
        return
      }
      // optOut clears the launch-time snackbar too: having answered here is
      // answering the same question it asks.
      await updateLocal({ granted: true, optOut: false })
      if (supportsPush) {
        try {
          await enablePush()
        } catch {
          showWarning({
            title: t('notifications.registrationFailedTitle'),
            message: t('notifications.pushOnlyFailed'),
          })
        }
      }
    } catch {
      showError({ message: t('notifications.preferenceUpdateFailed') })
    } finally {
      setDeviceBusy(false)
    }
  }

  const savePreference = async changes => {
    setSavingPreference(true)
    try {
      const response = await UpdateNotificationPreferences({
        profile,
        overrides: notificationPreference?.overrides ?? {},
        digestHour: notificationPreference?.digestHour ?? 8,
        ...changes,
      })
      if (response.status !== 200) throw new Error('Unable to save preferences')
      await refetchNotificationPreference()
    } catch {
      showError({ message: t('notifications.preferenceUpdateFailed') })
    } finally {
      setSavingPreference(false)
    }
  }

  const changeProfile = next => {
    if (!next) return
    if (!isPlus && !freeProfiles.has(next)) {
      showPaywall(PAYWALL_REASON.ADVANCED_REMINDERS)
      return
    }
    if (next === profile) return
    // Custom has no defaults of its own: the server resolves it from overrides
    // alone, so posting it bare would mute every event type in one tap. Seed it
    // with the mix currently in effect so "Custom" means "start from here".
    savePreference(
      next === 'custom'
        ? { profile: next, overrides: { ...effective } }
        : { profile: next, overrides: {} },
    )
  }

  // Overrides are stored sparsely against the profile's defaults, so clearing
  // them is what puts the user back on the profile they picked.
  const resetToProfile = () => savePreference({ overrides: {} })

  const removeDevice = async device => {
    setRemovingDevice(device.deviceId)
    try {
      const isCurrentDevice = device.deviceId === currentDevice?.id
      // unregisterPushNotifications also halts the native registration state
      // machine and persists the opt-out, which a direct UnregisterDeviceToken
      // call on the current device would not do.
      const removed = isCurrentDevice
        ? await unregisterPushNotifications()
        : (await UnregisterDeviceToken(device.deviceId, null)).ok
      if (!removed) throw new Error('Unable to unregister device')
      await refetchDevices()
    } catch {
      showError({ message: t('notifications.unregisterFailed') })
    } finally {
      setRemovingDevice(null)
    }
  }

  const renderEvent = (eventType, isSummary = false) => (
    <ToggleRow
      key={eventType}
      title={t(`notifications.${events[eventType]}Title`)}
      hint={
        isSummary ? t(`notifications.${events[eventType]}Label`) : undefined
      }
      locked={
        isPlanKnown &&
        !isPlus &&
        !freeEvents.has(eventType) &&
        !effective?.[eventType]
      }
      checked={Boolean(effective?.[eventType])}
      disabled={savingPreference || !notificationPreference}
      onChange={() => {
        const enabled = !effective?.[eventType]
        if (enabled && !isPlus && !freeEvents.has(eventType)) {
          showPaywall(
            isSummary
              ? PAYWALL_REASON.TASK_SUMMARIES
              : PAYWALL_REASON.ADVANCED_REMINDERS,
          )
          return
        }
        savePreference({
          overrides: {
            ...notificationPreference?.overrides,
            [eventType]: enabled,
          },
        })
      }}
    />
  )
  const registered = deviceTokens?.some(
    device => device.deviceId === currentDevice?.id,
  )

  return (
    <SettingsLayout title={t('notifications.title')}>
      <Box
        id='notifications'
        sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}
      >
        {native && (
          <SettingsRows>
            <ToggleRow
              title={t('notifications.onDevice')}
              checked={Boolean(local.granted)}
              disabled={deviceBusy || official === undefined}
              onChange={toggleNotifications}
            />
            {local.granted && (
              <SettingsRow title={t('notifications.testNotification')}>
                <Button
                  variant='outlined'
                  color='neutral'
                  size='sm'
                  aria-label={t('notifications.testNotification')}
                  loading={testing}
                  onClick={async () => {
                    setTesting(true)
                    try {
                      await LocalNotifications.schedule({
                        notifications: [
                          {
                            title: t('notifications.testNotification'),
                            body: t('notifications.testNotificationBody'),
                            id: 1,
                            schedule: { at: new Date(Date.now() + 2000) },
                          },
                        ],
                      })
                    } catch {
                      showError({ message: t('notifications.testFailed') })
                    } finally {
                      setTesting(false)
                    }
                  }}
                >
                  <SendRounded />
                </Button>
              </SettingsRow>
            )}
          </SettingsRows>
        )}

        <SettingsGroup title={t('notifications.summaries')}>
          <SettingsRows>
            {summaries.map(([key]) => renderEvent(key, true))}
            {digestOn && (
              <SettingsRow
                id='digest-time-label'
                title={t('notifications.digestHourLabel')}
                hint={
                  userProfile?.timezone?.replace(/_/g, ' ') ||
                  t('notifications.digestHourHelper')
                }
              >
                <Select
                  slotProps={{
                    button: {
                      'aria-labelledby': 'digest-time-label',
                      'aria-describedby': 'digest-time-label-hint',
                    },
                  }}
                  value={notificationPreference.digestHour ?? 8}
                  disabled={savingPreference}
                  onChange={(_, hour) =>
                    hour !== null &&
                    savePreference({ digestHour: Number(hour) })
                  }
                  sx={{ minWidth: 112, minHeight: 44 }}
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <Option key={hour} value={hour} sx={{ minHeight: 44 }}>
                      {digestHourLabel(hour)}
                    </Option>
                  ))}
                </Select>
              </SettingsRow>
            )}
          </SettingsRows>
          {noDelivery && (
            <Typography
              role='status'
              level='body-sm'
              textColor='text.secondary'
              sx={{ mt: 1, px: 0.5 }}
            >
              {t(
                supportsPush
                  ? 'notifications.noDelivery'
                  : 'notifications.noDeliveryApps',
              )}
            </Typography>
          )}
        </SettingsGroup>

        <SettingsGroup title={t('notifications.taskAlerts')}>
          <SettingsRows>
            {taskGroups.map(group => {
              const count = group.events.filter(
                ([key]) => effective?.[key],
              ).length
              return (
                <SettingsDisclosure
                  key={group.label}
                  title={t(`notifications.${group.label}`)}
                  value={
                    effective &&
                    (count
                      ? t('notifications.enabledCount', { count })
                      : t('common.off'))
                  }
                >
                  <SettingsRows flush>
                    {group.events.map(([key]) => renderEvent(key))}
                  </SettingsRows>
                </SettingsDisclosure>
              )
            })}
          </SettingsRows>
        </SettingsGroup>

        <SettingsGroup title={t('notifications.deliveryTitle')}>
          <SettingsRows>
            {supportsPush &&
              native &&
              local.granted &&
              currentDevice &&
              deviceTokens &&
              !registered && (
                <SettingsRow
                  title={t('notifications.currentDevice', {
                    platform:
                      currentDevice.platform === 'ios' ? 'iOS' : 'Android',
                    model: currentDevice.model,
                  })}
                  hint={t('notifications.currentDeviceNotRegistered')}
                >
                  <Button
                    size='sm'
                    loading={deviceBusy}
                    disabled={deviceTokens.length >= 5}
                    onClick={retryPush}
                  >
                    {t(
                      deviceTokens.length >= 5
                        ? 'notifications.limitReached'
                        : 'notifications.registerDevice',
                    )}
                  </Button>
                </SettingsRow>
              )}
            {deviceTokens?.length > 0 && (
              <SettingsDisclosure
                title={t('notifications.registeredDevices', {
                  count: deviceTokens.length,
                })}
              >
                <SettingsRows flush>
                  {deviceTokens.map(device => {
                    const name =
                      device.deviceModel ||
                      `${device.platform === 'ios' ? 'iOS' : 'Android'} ${t('notifications.unknownDevice')}`
                    return (
                      <SettingsRow
                        key={device.id}
                        title={
                          <Box
                            component='span'
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1,
                            }}
                          >
                            {device.platform === 'ios' ? (
                              <Apple />
                            ) : (
                              <Android />
                            )}
                            {name}
                          </Box>
                        }
                        badge={
                          device.deviceId === currentDevice?.id && (
                            <Chip size='sm'>
                              {t('notifications.thisDevice')}
                            </Chip>
                          )
                        }
                        hint={
                          device.createdAt &&
                          t('notifications.deviceCreatedAt', {
                            date: fmt.date(device.createdAt),
                          })
                        }
                      >
                        <Button
                          variant='plain'
                          color='danger'
                          size='sm'
                          loading={removingDevice === device.deviceId}
                          disabled={removingDevice !== null}
                          onClick={() => removeDevice(device)}
                          aria-label={`${t('common.remove')} ${name}`}
                        >
                          {t('common.remove')}
                        </Button>
                      </SettingsRow>
                    )
                  })}
                </SettingsRows>
              </SettingsDisclosure>
            )}
            <SettingsLinks ids={['notification-integrations']} flush />
          </SettingsRows>
        </SettingsGroup>

        <SettingsRows>
          <SettingsDisclosure
            title={t('notifications.preset')}
            value={
              notificationPreference &&
              (overrideCount > 0 && profile !== 'custom'
                ? t('notifications.modifiedPreset', {
                    preset: t(`notifications.${profiles[profile]}`),
                  })
                : t(`notifications.${profiles[profile]}`))
            }
          >
            <Box sx={{ py: 1.5 }}>
              <FormControl
                disabled={savingPreference || !notificationPreference}
              >
                <FormLabel>{t('notifications.profileLabel')}</FormLabel>
                <Select
                  value={profile}
                  onChange={(_, next) => changeProfile(next)}
                  sx={{ mt: 0.5 }}
                >
                  {Object.entries(profiles).map(([value, label]) => (
                    <Option key={value} value={value}>
                      {t(`notifications.${label}`)}
                      {!isPlus && !freeProfiles.has(value) && (
                        <LockOutlined
                          sx={{
                            fontSize: 16,
                            color: 'text.tertiary',
                            ml: 'auto',
                          }}
                        />
                      )}
                    </Option>
                  ))}
                </Select>
                <FormHelperText sx={{ mt: 1, display: 'block' }}>
                  {enabledSummary()}
                  <br />
                  {t('notifications.presetHint')}
                </FormHelperText>
              </FormControl>
              {/* Overrides live alongside the profile rather than switching it
                  to Custom, so without this the select keeps reading
                  "Balanced" over a mix the user edited themselves. */}
              {overrideCount > 0 && profile !== 'custom' && (
                <Box
                  sx={{
                    alignItems: 'center',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 1,
                    mt: 1.5,
                  }}
                >
                  <Chip size='sm' variant='soft' color='primary'>
                    {t('notifications.profileCustomized', {
                      count: overrideCount,
                    })}
                  </Chip>
                  <Button
                    size='sm'
                    variant='plain'
                    disabled={savingPreference}
                    onClick={resetToProfile}
                  >
                    {t('notifications.resetToProfile', {
                      profile: t(`notifications.${profiles[profile]}`),
                    })}
                  </Button>
                </Box>
              )}
            </Box>
          </SettingsDisclosure>
        </SettingsRows>
      </Box>
    </SettingsLayout>
  )
}

export default NotificationSetting
