import { Box, Chip, Switch } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import RealTimeSettings from '../../components/RealTimeSettings'
import { useNotification } from '../../service/NotificationProvider'
import { offlineDB } from '../../utils/OfflineDB'
import {
  clearBrowserCacheStorage,
  isOfflineFeatureEnabled,
  setOfflineFeatureEnabled,
  subscribeToOfflineFeature,
} from '../../utils/OfflineFeatureToggle'
import { syncEngine } from '../../utils/SyncEngine'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import SettingsLayout from './SettingsLayout'
import { SettingsSubpages } from './SettingsLinks'
import SettingsRow, { SettingsRows } from './SettingsRow'

const AdvancedSettings = () => {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const { showNotification } = useNotification()

  const [offlineEnabled, setOfflineEnabled] = useState(
    isOfflineFeatureEnabled(),
  )
  const [offlineLoading, setOfflineLoading] = useState(false)
  const [confirmModalConfig, setConfirmModalConfig] = useState({})

  useEffect(() => {
    const unsubscribe = subscribeToOfflineFeature(setOfflineEnabled)
    return unsubscribe
  }, [])

  const disableOfflineSupport = async () => {
    setOfflineLoading(true)
    try {
      await offlineDB.clearAll()
      await clearBrowserCacheStorage()
      setOfflineFeatureEnabled(false)
      queryClient.removeQueries({ queryKey: ['pendingCommands'] })
      queryClient.removeQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries()
      showNotification({
        type: 'success',
        message: t('advanced.offlineDisabled'),
      })
    } catch {
      setOfflineFeatureEnabled(false)
      queryClient.removeQueries({ queryKey: ['pendingCommands'] })
      queryClient.removeQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries()
      showNotification({
        type: 'warning',
        message: t('advanced.offlineDisabledPartial'),
      })
    } finally {
      setOfflineLoading(false)
    }
  }

  const showDisableOfflineConfirmation = () => {
    setConfirmModalConfig({
      isOpen: true,
      title: t('advanced.offlineDisableTitle'),
      message: t('advanced.offlineDisableMessage'),
      confirmText: t('advanced.offlineDisableConfirm'),
      cancelText: t('common.cancel'),
      color: 'danger',
      onClose: isConfirmed => {
        setConfirmModalConfig({})
        if (isConfirmed) {
          disableOfflineSupport()
        }
      },
    })
  }

  const handleOfflineToggle = async event => {
    const nextEnabled = !!event.target.checked

    if (nextEnabled) {
      setOfflineFeatureEnabled(true)
      await syncEngine.sync()
      queryClient.invalidateQueries()
      showNotification({
        type: 'success',
        message: t('advanced.offlineEnabled'),
      })
      return
    }

    showDisableOfflineConfirmation()
  }

  return (
    <SettingsLayout title={t('advanced.title')}>
      {/* What turning offline support off destroys is spelled out in the
          confirmation, at the moment it matters. */}
      <SettingsRows>
        <SettingsRow
          id='settings-offline-support'
          title={t('advanced.offlineTitle')}
          hint={offlineLoading ? t('advanced.clearingOffline') : undefined}
          badge={
            <Chip size='sm' variant='soft'>
              {t('common.earlyAccess')}
            </Chip>
          }
        >
          <Switch
            checked={offlineEnabled}
            onChange={handleOfflineToggle}
            disabled={offlineLoading}
            color={offlineEnabled ? 'primary' : 'neutral'}
            slotProps={{
              input: {
                'aria-labelledby': 'settings-offline-support',
                'aria-busy': offlineLoading,
              },
            }}
          />
        </SettingsRow>
        <RealTimeSettings />
      </SettingsRows>
      <Box sx={{ mt: 2 }}>
        <SettingsSubpages parent='advanced' />
      </Box>
      {confirmModalConfig?.isOpen && (
        <ConfirmationModal config={confirmModalConfig} />
      )}
    </SettingsLayout>
  )
}

export default AdvancedSettings
