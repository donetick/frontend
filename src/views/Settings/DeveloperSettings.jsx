import { LocalNotifications } from '@capacitor/local-notifications'
import { Refresh, Star, Token } from '@mui/icons-material'
import { Box, Button, Card, Chip, Divider, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useLocalization } from '../../contexts/LocalizationContext'
import { networkManager } from '../../hooks/NetworkManager'
import useConfirmationModal from '../../hooks/useConfirmationModal'
import { useSSEContext } from '../../hooks/useSSEContext'
import { useUserProfile } from '../../queries/UserQueries'
import {
  evaluatePromptEligibility,
  isFeedbackSubmissionConfigured,
  isRawChatWebhookConfigured,
  requestStoreReview,
  resetFeedbackState,
  setDevForcedPrompt,
} from '../../service/FeedbackService'
import { useNotification } from '../../service/NotificationProvider'
import { resetPolicyUpdate } from '../../service/PolicyUpdateService'
import { apiClient } from '../../utils/ApiClient'
import { commandQueue } from '../../utils/CommandQueue'
import { RefreshToken } from '../../utils/Fetcher'
import { offlineDB } from '../../utils/OfflineDB'
import { syncEngine } from '../../utils/SyncEngine'
import { getRefreshTokenExpiry, isNative } from '../../utils/TokenStorage'
import BulkTaskImportModal from '../components/BulkTaskImportModal'
import FeedbackModal from '../Modals/FeedbackModal'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import PolicyUpdateModal from '../Modals/PolicyUpdateModal'
import SettingsLayout from './SettingsLayout'

const DeveloperSettings = () => {
  const { t } = useTranslation('settings')
  return (
    <SettingsLayout title={t('overview.sections.developer.title')}>
      <DeveloperTools />
    </SettingsLayout>
  )
}

const DeveloperTools = () => {
  const { t } = useTranslation('settings')
  const { fmt } = useLocalization()
  const diagnostic = (key, options) =>
    t(`developer.diagnostics.${key}`, options)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { confirmModalConfig, showConfirmation } = useConfirmationModal()
  const { data: userProfile } = useUserProfile()
  const {
    error: sseError,
    getConnectionStatus,
    getDebugInfo,
    isConnected,
    isConnecting,
    lastEvent,
  } = useSSEContext()

  const [accessTokenExpiry, setAccessTokenExpiry] = useState(null)
  const [refreshTokenExpiry, setRefreshTokenExpiry] = useState(null)
  const [timeLeft, setTimeLeft] = useState({
    access: null,
    refresh: null,
  })
  const [isNativePlatform, setIsNativePlatform] = useState(false)
  const [sseDebugInfo, setSSEDebugInfo] = useState(null)
  const [timeSinceLastHeartbeat, setTimeSinceLastHeartbeat] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isRefreshingDirect, setIsRefreshingDirect] = useState(false)
  const [scheduledNotifications, setScheduledNotifications] = useState([])
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false)
  const [isResettingSync, setIsResettingSync] = useState(false)
  const [bulkImportOpen, setBulkImportOpen] = useState(false)
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false)
  const [policyModalOpen, setPolicyModalOpen] = useState(false)
  const [feedbackEligibility, setFeedbackEligibility] = useState(null)
  const [syncDiagnostics, setSyncDiagnostics] = useState({
    cursor: null,
    lastSync: null,
    pendingCount: 0,
    failedCount: 0,
    syncing: false,
    syncError: null,
    isOnline: networkManager.isOnline,
    isNetworkOn: networkManager.isNetworkOn,
    offlineSince: networkManager.offlineSince,
    lastChecked: networkManager.lastChecked,
  })

  const { showNotification } = useNotification()

  const refreshSyncDiagnostics = useCallback(async () => {
    try {
      const [cursor, lastSync, pendingCommands, failedCommands] =
        await Promise.all([
          offlineDB.getSyncCursor(),
          offlineDB.getLastSyncTime(),
          commandQueue.getPending(),
          commandQueue.getFailed(),
        ])

      setSyncDiagnostics(prev => ({
        ...prev,
        cursor,
        lastSync,
        pendingCount: pendingCommands.length,
        failedCount: failedCommands.length,
        isOnline: networkManager.isOnline,
        isNetworkOn: networkManager.isNetworkOn,
        offlineSince: networkManager.offlineSince,
        lastChecked: networkManager.lastChecked,
      }))
    } catch (error) {
      console.error('Failed to load sync diagnostics:', error)
    }
  }, [])

  useEffect(() => {
    setIsNativePlatform(isNative())

    const loadTokenData = async () => {
      const accessExpiry = localStorage.getItem('token_expiry')
      setAccessTokenExpiry(accessExpiry)

      if (isNative()) {
        const refreshExpiry = await getRefreshTokenExpiry()
        setRefreshTokenExpiry(refreshExpiry)
      }
    }

    const loadScheduledNotifications = async () => {
      if (isNative()) {
        setIsLoadingNotifications(true)
        try {
          const pending = await LocalNotifications.getPending()
          // Sort by schedule time (earliest first)
          const sorted = pending.notifications.sort((a, b) => {
            const timeA = a.schedule?.at ? new Date(a.schedule.at).getTime() : 0
            const timeB = b.schedule?.at ? new Date(b.schedule.at).getTime() : 0
            return timeA - timeB
          })
          setScheduledNotifications(sorted)
        } catch (error) {
          console.error('Error loading scheduled notifications:', error)
        } finally {
          setIsLoadingNotifications(false)
        }
      }
    }

    loadTokenData()
    loadScheduledNotifications()
    refreshSyncDiagnostics()
  }, [refreshSyncDiagnostics])

  useEffect(() => {
    const unsubscribeSync = syncEngine.onSyncStateChange(state => {
      setSyncDiagnostics(prev => ({
        ...prev,
        syncing:
          typeof state.syncing === 'boolean' ? state.syncing : prev.syncing,
        syncError: Object.prototype.hasOwnProperty.call(state, 'error')
          ? state.error
          : prev.syncError,
        lastSync: state.lastSync ?? prev.lastSync,
      }))
    })

    networkManager.registerNetworkListener(() => {
      setSyncDiagnostics(prev => ({
        ...prev,
        isOnline: networkManager.isOnline,
        isNetworkOn: networkManager.isNetworkOn,
        offlineSince: networkManager.offlineSince,
        lastChecked: networkManager.lastChecked,
      }))
    })

    const interval = setInterval(() => {
      refreshSyncDiagnostics()
    }, 5000)

    return () => {
      unsubscribeSync()
      clearInterval(interval)
    }
  }, [refreshSyncDiagnostics])

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date()

      let accessTime = null
      if (accessTokenExpiry) {
        const accessExpiryDate = new Date(accessTokenExpiry)
        const diff = accessExpiryDate - now
        accessTime = diff > 0 ? diff : 0
      }

      let refreshTime = null
      if (refreshTokenExpiry) {
        const refreshExpiryDate = new Date(refreshTokenExpiry)
        const diff = refreshExpiryDate - now
        refreshTime = diff > 0 ? diff : 0
      }

      setTimeLeft({
        access: accessTime,
        refresh: refreshTime,
      })

      if (getDebugInfo) {
        const debugInfo = getDebugInfo()
        setSSEDebugInfo(debugInfo)
        setTimeSinceLastHeartbeat(debugInfo.timeSinceLastHeartbeat)
      }
    }

    calculateTimeLeft()
    const interval = setInterval(calculateTimeLeft, 1000)

    return () => clearInterval(interval)
  }, [accessTokenExpiry, refreshTokenExpiry, getDebugInfo])

  const formatTimeLeft = milliseconds => {
    if (milliseconds === null) return diagnostic('unavailable')
    if (milliseconds === 0) return diagnostic('expired')

    const totalSeconds = Math.floor(milliseconds / 1000)
    const days = Math.floor(totalSeconds / 86400)
    const hours = Math.floor((totalSeconds % 86400) / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60

    const parts = []
    if (days > 0) parts.push(diagnostic('duration.days', { count: days }))
    if (hours > 0) parts.push(diagnostic('duration.hours', { count: hours }))
    if (minutes > 0)
      parts.push(diagnostic('duration.minutes', { count: minutes }))
    if (seconds > 0 || parts.length === 0)
      parts.push(diagnostic('duration.seconds', { count: seconds }))

    return parts.join(' ')
  }

  const getExpiryStatus = milliseconds => {
    if (milliseconds === null) return 'neutral'
    if (milliseconds === 0) return 'danger'
    if (milliseconds < 5 * 60 * 1000) return 'warning' // Less than 5 minutes
    return 'success'
  }

  const handleRefreshToken = async () => {
    setIsRefreshing(true)
    try {
      const result = await apiClient.refreshToken()

      if (result.success) {
        showNotification({
          type: 'success',
          message: t('developer.tokenRefreshed'),
        })

        // Reload token expiry data
        const accessExpiry = localStorage.getItem('token_expiry')
        setAccessTokenExpiry(accessExpiry)

        if (isNativePlatform) {
          const refreshExpiry = await getRefreshTokenExpiry()
          setRefreshTokenExpiry(refreshExpiry)
        }
      } else {
        showNotification({
          type: 'error',
          message: diagnostic('tokenRefreshFailed', { error: result.error }),
        })
      }
    } catch (error) {
      showNotification({
        type: 'error',
        message: diagnostic('tokenRefreshFailed', { error: error.message }),
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleDirectRefreshToken = async () => {
    setIsRefreshingDirect(true)
    try {
      const response = await RefreshToken()

      if (response.ok) {
        const data = await response.json()
        showNotification({
          type: 'success',
          message: t('developer.endpointCalled'),
        })

        // Reload token expiry data
        const accessExpiry = localStorage.getItem('token_expiry')
        setAccessTokenExpiry(accessExpiry)

        if (isNativePlatform) {
          const refreshExpiry = await getRefreshTokenExpiry()
          setRefreshTokenExpiry(refreshExpiry)
        }

        console.log('Refresh token response:', data)
      } else {
        const error = await response.text()
        showNotification({
          type: 'error',
          message: diagnostic('endpointFailed', {
            status: response.status,
            error,
          }),
        })
      }
    } catch (error) {
      showNotification({
        type: 'error',
        message: diagnostic('endpointError', { error: error.message }),
      })
    } finally {
      setIsRefreshingDirect(false)
    }
  }

  const handleRefreshNotifications = async () => {
    if (!isNativePlatform) return

    setIsLoadingNotifications(true)
    try {
      const pending = await LocalNotifications.getPending()
      // Sort by schedule time (earliest first)
      const sorted = pending.notifications.sort((a, b) => {
        const timeA = a.schedule?.at ? new Date(a.schedule.at).getTime() : 0
        const timeB = b.schedule?.at ? new Date(b.schedule.at).getTime() : 0
        return timeA - timeB
      })
      setScheduledNotifications(sorted)
      showNotification({
        type: 'success',
        message: diagnostic('notificationsLoaded', { count: sorted.length }),
      })
    } catch (error) {
      console.error('Error loading scheduled notifications:', error)
      showNotification({
        type: 'error',
        message: diagnostic('notificationsFailed', { error: error.message }),
      })
    } finally {
      setIsLoadingNotifications(false)
    }
  }

  const handleResetDatabaseAndResync = async () => {
    showConfirmation(
      diagnostic('resetConfirm'),
      diagnostic('resetTitle'),
      async () => {
        setIsResettingSync(true)
        try {
          await offlineDB.clearAll()

          showNotification({
            type: 'success',
            message: t('developer.clearDbCleared'),
          })

          const didSync = await syncEngine.sync()
          if (didSync) {
            await queryClient.invalidateQueries()
            showNotification({
              type: 'success',
              message: t('developer.clearDbDone'),
            })
          } else {
            showNotification({
              type: 'warning',
              message: diagnostic('resetIncomplete'),
            })
          }
        } catch (error) {
          console.error('Failed to reset database and resync:', error)
          showNotification({
            type: 'error',
            message: diagnostic('resetFailed', { error: error.message }),
          })
        } finally {
          await refreshSyncDiagnostics()
          setIsResettingSync(false)
        }
      },
      diagnostic('resetAction'),
      t('common:cancel'),
      'danger',
    )
  }

  const refreshFeedbackEligibility = useCallback(async () => {
    const result = await evaluatePromptEligibility({ userProfile })
    setFeedbackEligibility(result)
    return result
  }, [userProfile])

  useEffect(() => {
    refreshFeedbackEligibility()
  }, [refreshFeedbackEligibility])

  const handleForceFeedbackPrompt = async () => {
    await setDevForcedPrompt(true)
    await refreshFeedbackEligibility()
    showNotification({
      type: 'success',
      message: diagnostic('feedbackNext'),
    })
  }

  const handleForcePolicyUpdate = async () => {
    await resetPolicyUpdate()
    showNotification({
      type: 'success',
      message: diagnostic('policyNext'),
    })
  }

  const handleResetFeedbackState = async () => {
    await resetFeedbackState()
    await refreshFeedbackEligibility()
    showNotification({
      type: 'success',
      message: diagnostic('feedbackReset'),
    })
  }

  const handleRequestStoreReview = async () => {
    const requested = await requestStoreReview()
    await refreshFeedbackEligibility()
    showNotification({
      type: requested ? 'success' : 'warning',
      message: requested
        ? diagnostic('reviewRequested')
        : diagnostic('reviewNativeOnly'),
    })
  }

  const getNotificationStatusColor = scheduleTime => {
    if (!scheduleTime) return 'neutral'

    const now = new Date()
    const scheduledDate = new Date(scheduleTime)
    const diffMs = scheduledDate - now

    if (diffMs < 0) return 'danger' // Past due
    if (diffMs < 5 * 60 * 1000) return 'warning' // Less than 5 minutes
    if (diffMs < 60 * 60 * 1000) return 'primary' // Less than 1 hour
    return 'success' // More than 1 hour
  }

  const formatDateTime = timestamp => {
    if (!timestamp) return diagnostic('unavailable')
    return fmt.dateTime(timestamp)
  }

  return (
    <div className='grid gap-4' id='developer'>
      {bulkImportOpen && (
        <BulkTaskImportModal onClose={() => setBulkImportOpen(false)} />
      )}
      <Typography level='body-sm'>{t('developer.intro')}</Typography>

      <Card variant='outlined'>
        <Typography level='title-lg'>{t('chores:bulkImport.title')}</Typography>
        <Button onClick={() => setBulkImportOpen(true)}>
          {t('chores:bulkImport.title')}
        </Button>
      </Card>

      {import.meta.env.DEV && (
        <Card variant='outlined'>
          <Typography level='title-lg'>{diagnostic('previewTitle')}</Typography>
          <Typography level='body-sm'>
            {diagnostic('previewDescription')}
          </Typography>
          <Button onClick={() => navigate('/debug/onboarding')}>
            {diagnostic('previewOpen')}
          </Button>
        </Card>
      )}

      <Card variant='outlined'>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Typography level='title-lg'>{diagnostic('authTokens')}</Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button
                size='sm'
                variant='soft'
                startDecorator={<Refresh />}
                onClick={handleRefreshToken}
                loading={isRefreshing}
                disabled={isRefreshing || isRefreshingDirect}
              >
                {diagnostic('refreshToken')}
              </Button>
              <Button
                size='sm'
                variant='outlined'
                color='neutral'
                startDecorator={<Token />}
                onClick={handleDirectRefreshToken}
                loading={isRefreshingDirect}
                disabled={isRefreshing || isRefreshingDirect}
              >
                {diagnostic('refreshEndpoint')}
              </Button>
            </Box>
          </Box>

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('accessToken')}
            </Typography>
            <Box
              sx={{
                display: 'flex',
                gap: 1,
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <Typography level='body-sm'>{diagnostic('timeLeft')}</Typography>
              <Chip color={getExpiryStatus(timeLeft.access)} variant='soft'>
                {formatTimeLeft(timeLeft.access)}
              </Chip>
            </Box>
            {accessTokenExpiry && (
              <Typography level='body-xs' sx={{ mt: 0.5 }} color='neutral'>
                {diagnostic('expires', {
                  time: fmt.dateTime(accessTokenExpiry),
                })}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('refreshTokenLabel')}
            </Typography>
            {isNativePlatform ? (
              <>
                <Box
                  sx={{
                    display: 'flex',
                    gap: 1,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                  }}
                >
                  <Typography level='body-sm'>
                    {diagnostic('timeLeft')}
                  </Typography>
                  <Chip
                    color={getExpiryStatus(timeLeft.refresh)}
                    variant='soft'
                  >
                    {formatTimeLeft(timeLeft.refresh)}
                  </Chip>
                </Box>
                {refreshTokenExpiry && (
                  <Typography level='body-xs' sx={{ mt: 0.5 }} color='neutral'>
                    {diagnostic('expires', {
                      time: fmt.dateTime(refreshTokenExpiry),
                    })}
                  </Typography>
                )}
              </>
            ) : (
              <Typography level='body-sm' color='neutral'>
                {t('developer.refreshCookieNote')}
              </Typography>
            )}
          </Box>
        </Box>
      </Card>

      <Card variant='outlined'>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography level='title-lg'>{diagnostic('platformInfo')}</Typography>

          <Box>
            <Typography level='body-sm'>
              {diagnostic('platform')}
              {': '}
              <Chip variant='soft' size='sm'>
                {isNativePlatform ? diagnostic('native') : diagnostic('web')}
              </Chip>
            </Typography>
          </Box>
        </Box>
      </Card>

      <Card variant='outlined'>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Typography level='title-lg'>
              {diagnostic('syncNetwork')}
            </Typography>
            <Button
              size='sm'
              variant='soft'
              startDecorator={<Refresh />}
              onClick={refreshSyncDiagnostics}
            >
              {t('common:refresh')}
            </Button>
          </Box>

          <Divider />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography level='title-sm'>
              {diagnostic('networkStatus')}
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('connection')}
              {': '}
              <Chip
                size='sm'
                variant='soft'
                color={syncDiagnostics.isOnline ? 'success' : 'danger'}
              >
                {syncDiagnostics.isOnline
                  ? diagnostic('online')
                  : diagnostic('offline')}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('deviceNetwork')}
              {': '}
              <Chip
                size='sm'
                variant='soft'
                color={
                  syncDiagnostics.isNetworkOn === false
                    ? 'danger'
                    : syncDiagnostics.isNetworkOn === true
                      ? 'success'
                      : 'neutral'
                }
              >
                {syncDiagnostics.isNetworkOn === false
                  ? t('advanced.realtime.status.disconnected')
                  : syncDiagnostics.isNetworkOn === true
                    ? t('advanced.realtime.status.connected')
                    : diagnostic('unknown')}
              </Chip>
            </Typography>
            <Typography level='body-xs' color='neutral'>
              {diagnostic('offlineSince', {
                time: formatDateTime(syncDiagnostics.offlineSince),
              })}
            </Typography>
            <Typography level='body-xs' color='neutral'>
              {diagnostic('lastNetworkCheck', {
                time: formatDateTime(syncDiagnostics.lastChecked),
              })}
            </Typography>
          </Box>

          <Divider />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography level='title-sm'>{diagnostic('syncOffset')}</Typography>
            <Typography level='body-sm'>
              {diagnostic('syncCursor')}
              {': '}
              <Chip size='sm' variant='soft'>
                {syncDiagnostics.cursor ?? diagnostic('unavailable')}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('lastSync')}
              {': '}
              <Chip size='sm' variant='soft' color='primary'>
                {formatDateTime(syncDiagnostics.lastSync)}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('syncState')}
              {': '}
              <Chip
                size='sm'
                variant='soft'
                color={syncDiagnostics.syncing ? 'warning' : 'success'}
              >
                {syncDiagnostics.syncing
                  ? t('common:sync.syncing')
                  : diagnostic('idle')}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('pendingCommands')}
              {': '}
              <Chip size='sm' variant='soft' color='warning'>
                {syncDiagnostics.pendingCount}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('failedCommands')}
              {': '}
              <Chip
                size='sm'
                variant='soft'
                color={syncDiagnostics.failedCount > 0 ? 'danger' : 'success'}
              >
                {syncDiagnostics.failedCount}
              </Chip>
            </Typography>
            {syncDiagnostics.syncError && (
              <Typography level='body-sm' color='danger'>
                {diagnostic('syncError', { error: syncDiagnostics.syncError })}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography level='title-sm'>{diagnostic('recovery')}</Typography>
            <Typography level='body-xs' color='warning'>
              {diagnostic('recoveryHint')}
            </Typography>
            <Box>
              <Button
                size='sm'
                color='danger'
                variant='soft'
                onClick={handleResetDatabaseAndResync}
                loading={isResettingSync}
                disabled={isResettingSync || syncDiagnostics.syncing}
              >
                {diagnostic('resetAction')}
              </Button>
            </Box>
          </Box>
        </Box>
      </Card>

      <Card variant='outlined'>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Typography level='title-lg'>{diagnostic('feedback')}</Typography>
            <Button
              size='sm'
              variant='soft'
              startDecorator={<Refresh />}
              onClick={refreshFeedbackEligibility}
            >
              {t('common:refresh')}
            </Button>
          </Box>

          <Divider />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography level='title-sm'>
              {diagnostic('promptEligibility')}
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('autoShow')}
              {': '}
              <Chip
                size='sm'
                variant='soft'
                color={feedbackEligibility?.eligible ? 'success' : 'neutral'}
              >
                {feedbackEligibility?.eligible
                  ? t('common:yes')
                  : t('common:no')}
              </Chip>
              {feedbackEligibility?.forced && (
                <Chip size='sm' variant='soft' color='warning' sx={{ ml: 1 }}>
                  {diagnostic('forced')}
                </Chip>
              )}
            </Typography>
            {feedbackEligibility?.blockers?.length > 0 && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                {feedbackEligibility.blockers.map(blocker => (
                  <Typography key={blocker} level='body-xs' color='neutral'>
                    • {blocker}
                  </Typography>
                ))}
              </Box>
            )}
          </Box>

          <Divider />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography level='title-sm'>{diagnostic('state')}</Typography>
            <Typography level='body-sm'>
              {diagnostic('completions')}
              {': '}
              <Chip size='sm' variant='soft'>
                {feedbackEligibility?.state?.completions ??
                  diagnostic('unavailable')}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('lastSentiment')}
              {': '}
              <Chip size='sm' variant='soft'>
                {feedbackEligibility?.state?.lastSentiment ??
                  diagnostic('none')}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('dismissals')}
              {': '}
              <Chip size='sm' variant='soft'>
                {feedbackEligibility?.state?.dismissCount ?? 0}
              </Chip>
            </Typography>
            <Typography level='body-sm'>
              {diagnostic('optedOut')}
              {': '}
              <Chip
                size='sm'
                variant='soft'
                color={
                  feedbackEligibility?.state?.optedOut ? 'danger' : 'success'
                }
              >
                {feedbackEligibility?.state?.optedOut
                  ? t('common:yes')
                  : t('common:no')}
              </Chip>
            </Typography>
            <Typography level='body-xs' color='neutral'>
              {diagnostic('lastPrompted', {
                time: formatDateTime(
                  feedbackEligibility?.state?.lastPromptedAt,
                ),
              })}{' '}
              {feedbackEligibility?.state?.lastPromptedVersion
                ? diagnostic('onVersion', {
                    version: feedbackEligibility.state.lastPromptedVersion,
                  })
                : ''}
            </Typography>
            <Typography level='body-xs' color='neutral'>
              {diagnostic('reviewAt', {
                time: formatDateTime(
                  feedbackEligibility?.state?.reviewRequestedAt,
                ),
              })}
            </Typography>
            <Typography level='body-xs' color='neutral'>
              {diagnostic(
                isFeedbackSubmissionConfigured() ? 'webhookOn' : 'webhookOff',
                {
                  version:
                    feedbackEligibility?.version ?? diagnostic('unavailable'),
                },
              )}
            </Typography>
            {isRawChatWebhookConfigured() && (
              <Typography level='body-xs' color='danger'>
                {diagnostic('webhookWarning')}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography level='title-sm'>{t('common:actions')}</Typography>
            <Typography level='body-xs' color='neutral'>
              {diagnostic('forceHint')}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button
                size='sm'
                variant='soft'
                onClick={() => setFeedbackModalOpen(true)}
              >
                {diagnostic('openFeedback')}
              </Button>
              <Button
                size='sm'
                variant='outlined'
                color='neutral'
                onClick={handleForceFeedbackPrompt}
              >
                {diagnostic('forcePrompt')}
              </Button>
              <Button
                size='sm'
                variant='outlined'
                color='neutral'
                startDecorator={<Star />}
                onClick={handleRequestStoreReview}
                disabled={!isNativePlatform}
              >
                {diagnostic('requestReview')}
              </Button>
              <Button
                size='sm'
                variant='soft'
                color='danger'
                onClick={handleResetFeedbackState}
              >
                {diagnostic('resetFeedback')}
              </Button>
            </Box>
          </Box>
        </Box>
      </Card>

      <Card variant='outlined'>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography level='title-lg'>{diagnostic('policyTitle')}</Typography>
          <Divider />
          <Typography level='body-sm' color='neutral'>
            {diagnostic('policyHint')}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              size='sm'
              variant='soft'
              onClick={() => setPolicyModalOpen(true)}
            >
              {diagnostic('openNotice')}
            </Button>
            <Button
              size='sm'
              variant='outlined'
              color='neutral'
              onClick={handleForcePolicyUpdate}
            >
              {diagnostic('forcePrompt')}
            </Button>
          </Box>
        </Box>
      </Card>

      {isNativePlatform && (
        <Card variant='outlined'>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Typography level='title-lg'>
                {diagnostic('scheduledNotifications')}
              </Typography>
              <Button
                size='sm'
                variant='soft'
                startDecorator={<Refresh />}
                onClick={handleRefreshNotifications}
                loading={isLoadingNotifications}
                disabled={isLoadingNotifications}
              >
                {t('common:refresh')}
              </Button>
            </Box>

            <Divider />

            {scheduledNotifications.length === 0 ? (
              <Typography level='body-sm' color='neutral'>
                {diagnostic('noNotifications')}
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography level='body-sm'>
                  {diagnostic('totalScheduled')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {scheduledNotifications.length}
                  </Chip>
                </Typography>

                <Divider />

                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.5,
                    maxHeight: '400px',
                    overflowY: 'auto',
                  }}
                >
                  {scheduledNotifications.map((notification, index) => {
                    const scheduleTime = notification.schedule?.at
                    const scheduledDate = scheduleTime
                      ? new Date(scheduleTime)
                      : null
                    const now = new Date()
                    const timeUntil = scheduledDate ? scheduledDate - now : null

                    return (
                      <Card
                        key={notification.id || index}
                        variant='soft'
                        size='sm'
                      >
                        <Box
                          sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 0.5,
                          }}
                        >
                          <Typography level='title-sm'>
                            {notification.title || diagnostic('untitled')}
                          </Typography>
                          <Typography level='body-xs' color='neutral'>
                            {notification.body || diagnostic('noBody')}
                          </Typography>

                          <Box
                            sx={{
                              display: 'flex',
                              gap: 1,
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              mt: 0.5,
                            }}
                          >
                            {scheduledDate && (
                              <>
                                <Chip
                                  size='sm'
                                  variant='soft'
                                  color={getNotificationStatusColor(
                                    scheduleTime,
                                  )}
                                >
                                  {timeUntil && timeUntil > 0
                                    ? formatTimeLeft(timeUntil)
                                    : diagnostic('pastDue')}
                                </Chip>
                                <Typography level='body-xs' color='neutral'>
                                  {fmt.dateTime(scheduledDate)}
                                </Typography>
                              </>
                            )}
                            {notification.extra?.choreId && (
                              <Chip size='sm' variant='outlined'>
                                {diagnostic('taskId', {
                                  id: notification.extra.choreId,
                                })}
                              </Chip>
                            )}
                          </Box>
                        </Box>
                      </Card>
                    )
                  })}
                </Box>
              </Box>
            )}
          </Box>
        </Card>
      )}

      <Card variant='outlined'>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography level='title-lg'>{diagnostic('sse')}</Typography>

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('connectionStatus')}
            </Typography>
            <Box
              sx={{
                display: 'flex',
                gap: 1,
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <Chip
                color={
                  isConnected ? 'success' : isConnecting ? 'warning' : 'neutral'
                }
                variant='soft'
              >
                {getConnectionStatus
                  ? t(`advanced.realtime.status.${getConnectionStatus()}`)
                  : diagnostic('unknown')}
              </Chip>
            </Box>
            {sseError && (
              <Typography level='body-sm' color='danger' sx={{ mt: 0.5 }}>
                {diagnostic('error', { error: sseError })}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('lastEvent')}
            </Typography>
            {lastEvent ? (
              <>
                <Typography level='body-sm'>
                  {diagnostic('eventType')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {lastEvent.type}
                  </Chip>
                </Typography>
                <Typography level='body-xs' color='neutral' sx={{ mt: 0.5 }}>
                  {diagnostic('received', {
                    time: formatDateTime(lastEvent.timestamp),
                  })}
                </Typography>
              </>
            ) : (
              <Typography level='body-sm' color='neutral'>
                {diagnostic('noEvents')}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('heartbeatStatus')}
            </Typography>
            {sseDebugInfo?.lastHeartbeat ? (
              <>
                <Typography level='body-sm'>
                  {diagnostic('lastHeartbeat', {
                    time: fmt.dateTime(sseDebugInfo.lastHeartbeat),
                  })}
                </Typography>
                <Typography level='body-sm' sx={{ mt: 0.5 }}>
                  {diagnostic('sinceHeartbeat')}
                  {': '}
                  <Chip
                    variant='soft'
                    size='sm'
                    color={
                      timeSinceLastHeartbeat > 120000 ? 'warning' : 'success'
                    }
                  >
                    {formatTimeLeft(timeSinceLastHeartbeat)}
                  </Chip>
                </Typography>
              </>
            ) : (
              <Typography level='body-sm' color='neutral'>
                {diagnostic('noHeartbeat')}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('reconnection')}
            </Typography>
            {sseDebugInfo ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                {sseDebugInfo.nextReconnectTime ? (
                  <>
                    <Typography level='body-sm'>
                      {diagnostic('nextReconnect', {
                        time: fmt.dateTime(sseDebugInfo.nextReconnectTime),
                      })}
                    </Typography>
                    <Typography level='body-sm'>
                      {diagnostic('untilReconnect')}
                      {': '}
                      <Chip variant='soft' size='sm' color='warning'>
                        {formatTimeLeft(sseDebugInfo.timeUntilReconnect)}
                      </Chip>
                    </Typography>
                    <Typography level='body-sm'>
                      {diagnostic('reconnectDelay')}
                      {': '}
                      <Chip variant='soft' size='sm'>
                        {formatTimeLeft(sseDebugInfo.currentReconnectDelay)}
                      </Chip>
                    </Typography>
                  </>
                ) : (
                  <Typography level='body-sm' color='neutral'>
                    {diagnostic('noReconnect')}
                  </Typography>
                )}
              </Box>
            ) : (
              <Typography level='body-sm' color='neutral'>
                {t('developer.noReconnectInfo')}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('timeouts')}
            </Typography>
            {sseDebugInfo ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                <Typography level='body-sm'>
                  {diagnostic('heartbeatTimeout')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {formatTimeLeft(sseDebugInfo.heartbeatTimeout)}
                  </Chip>
                </Typography>
                <Typography level='body-sm'>
                  {diagnostic('monitorInterval')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {formatTimeLeft(sseDebugInfo.heartbeatMonitorInterval)}
                  </Chip>
                </Typography>
                <Typography level='body-sm'>
                  {diagnostic('monitorTimeout')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {formatTimeLeft(sseDebugInfo.heartbeatMonitorTimeout)}
                  </Chip>
                </Typography>
                <Typography level='body-sm'>
                  {diagnostic('breakerReset')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {formatTimeLeft(sseDebugInfo.circuitBreakerResetTime)}
                  </Chip>
                </Typography>
              </Box>
            ) : (
              <Typography level='body-sm' color='neutral'>
                {t('developer.noTimeoutInfo')}
              </Typography>
            )}
          </Box>

          <Divider />

          <Box>
            <Typography level='title-sm' mb={1}>
              {diagnostic('debugInfo')}
            </Typography>
            {sseDebugInfo ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                <Typography level='body-sm'>
                  {diagnostic('reconnectAttempts')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {sseDebugInfo.reconnectAttempts} /{' '}
                    {sseDebugInfo.maxReconnectAttempts}
                  </Chip>
                </Typography>
                <Typography level='body-sm'>
                  {diagnostic('circuitBreaker')}
                  {': '}
                  <Chip
                    variant='soft'
                    size='sm'
                    color={
                      sseDebugInfo.isCircuitBreakerOpen ? 'danger' : 'success'
                    }
                  >
                    {sseDebugInfo.isCircuitBreakerOpen ? 'OPEN' : 'CLOSED'}
                  </Chip>
                </Typography>
                <Typography level='body-sm'>
                  {diagnostic('connectionState')}
                  {': '}
                  <Chip variant='soft' size='sm'>
                    {sseDebugInfo.connectionState === 0
                      ? 'CONNECTING'
                      : sseDebugInfo.connectionState === 1
                        ? 'OPEN'
                        : 'CLOSED'}
                  </Chip>
                </Typography>
              </Box>
            ) : (
              <Typography level='body-sm' color='neutral'>
                {t('developer.noDebugInfo')}
              </Typography>
            )}
          </Box>
        </Box>
      </Card>

      <FeedbackModal
        open={feedbackModalOpen}
        onClose={() => {
          setFeedbackModalOpen(false)
          refreshFeedbackEligibility()
        }}
      />

      {/* Preview only — deliberately does not acknowledge, so opening it here
          never suppresses the real notice. */}
      <PolicyUpdateModal
        open={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
      />

      <ConfirmationModal config={confirmModalConfig} />
    </div>
  )
}

export default DeveloperSettings
