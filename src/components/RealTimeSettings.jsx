import { Chip, Switch } from '@mui/joy'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PAYWALL_REASON, usePaywall } from '../contexts/PaywallContext'
import { useSSEContext } from '../hooks/useSSEContext'
import { useUserProfile } from '../queries/UserQueries'
import { isPlusAccount } from '../utils/Helpers'
import SettingsRow from '../views/Settings/SettingsRow'

const REALTIME_TYPES = {
  DISABLED: 'disabled',
  SSE: 'sse',
}

const RealTimeSettings = () => {
  const { t } = useTranslation('settings')
  const { data: userProfile } = useUserProfile()
  const { showPaywall } = usePaywall()
  const sseContext = useSSEContext()
  const toggleId = useId()

  const getCurrentRealtimeType = () => {
    const sseEnabled = localStorage.getItem('sse_enabled') === 'true'
    return sseEnabled ? REALTIME_TYPES.SSE : REALTIME_TYPES.DISABLED
  }
  const [realtimeType, setRealtimeType] = useState(getCurrentRealtimeType)

  const handleRealtimeTypeChange = newValue => {
    if (!isPlusAccount(userProfile)) {
      showPaywall(PAYWALL_REASON.REALTIME_SYNC)
      return
    }

    setRealtimeType(newValue)
    switch (newValue) {
      case REALTIME_TYPES.DISABLED:
        localStorage.setItem('sse_enabled', 'false')
        sseContext.disconnect()
        break
      case REALTIME_TYPES.SSE:
        localStorage.setItem('sse_enabled', 'true')
        sseContext.connect()
        break
    }
  }

  const enabled = realtimeType !== REALTIME_TYPES.DISABLED
  const getStatus = () => {
    if (!enabled) return 'off'
    if (sseContext.isConnected) return 'connected'
    if (sseContext.isConnecting) return 'connecting'
    if (sseContext.error) return 'error'
    return 'disconnected'
  }
  const status = getStatus()
  const statusColor = {
    off: 'neutral',
    connected: 'success',
    connecting: 'warning',
    error: 'danger',
    disconnected: 'warning',
  }[status]

  return (
    <SettingsRow
      id={toggleId}
      title={t('advanced.realtime.toggleLabel')}
      badge={
        isPlusAccount(userProfile) ? (
          enabled && (
            <Chip role='status' size='sm' variant='soft' color={statusColor}>
              {t(`advanced.realtime.status.${status}`)}
            </Chip>
          )
        ) : (
          <Chip size='sm' variant='soft' color='primary'>
            Donetick Plus
          </Chip>
        )
      }
      // Working needs no explanation; not working does.
      hint={
        status === 'error'
          ? t('advanced.realtime.errored', { error: sseContext.error })
          : undefined
      }
    >
      <Switch
        checked={enabled}
        onChange={event =>
          handleRealtimeTypeChange(
            event.target.checked ? REALTIME_TYPES.SSE : REALTIME_TYPES.DISABLED,
          )
        }
        color={enabled ? 'primary' : 'neutral'}
        slotProps={{ input: { 'aria-labelledby': toggleId } }}
      />
    </SettingsRow>
  )
}

export default RealTimeSettings
