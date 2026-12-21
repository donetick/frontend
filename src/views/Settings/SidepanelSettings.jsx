import {
  CalendarMonth,
  History,
  Person,
  SupervisorAccount,
  TrendingUp,
  WavingHand,
} from '@mui/icons-material'
import { Button, Switch } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DEFAULT_SIDEPANEL_CONFIG,
  getSidepanelConfig,
  getSidepanelHidden,
  saveSidepanelConfig,
  saveSidepanelHidden,
} from '../../utils/SidepanelConfig'
import SettingsReorderList from './SettingsReorderList'
import SettingsSection from './SettingsSection'

const ICONS = {
  SupervisorAccount: <SupervisorAccount />,
  TrendingUp: <TrendingUp />,
  WavingHand: <WavingHand />,
  Person: <Person />,
  CalendarMonth: <CalendarMonth />,
  History: <History />,
}

// Composed into LayoutSettings, which only renders it on wide screens.
const SidepanelSettings = () => {
  const { t } = useTranslation('settings')
  const [config, setConfig] = useState(() =>
    [...getSidepanelConfig()].sort((a, b) => a.order - b.order),
  )
  const [hidden, setHidden] = useState(getSidepanelHidden)
  const saveConfig = newConfig => {
    setConfig(newConfig)
    saveSidepanelConfig(newConfig)
  }

  return (
    <SettingsSection
      title={t('layout.sidepanel.title')}
      action={
        <>
          {!hidden && (
            <Button
              variant='plain'
              color='neutral'
              size='sm'
              onClick={() => saveConfig(DEFAULT_SIDEPANEL_CONFIG)}
            >
              {t('sidepanel.resetToDefaults')}
            </Button>
          )}
          <Switch
            checked={!hidden}
            onChange={event => {
              const nextHidden = !event.target.checked
              setHidden(nextHidden)
              saveSidepanelHidden(nextHidden)
            }}
            color={!hidden ? 'primary' : 'neutral'}
            slotProps={{
              input: { 'aria-label': t('sidepanel.hidden.title') },
            }}
          />
        </>
      }
    >
      {!hidden && (
        <SettingsReorderList
          id='sidepanel-cards'
          items={config.map(item => ({
            ...item,
            label: t(`sidepanel.cards.${item.id}.name`, item.name),
            icon: ICONS[item.iconName] || <Person />,
          }))}
          onToggle={(id, enabled) =>
            saveConfig(
              config.map(item =>
                item.id === id
                  ? {
                      ...item,
                      enabled,
                      ...(item.removed && { removed: false }),
                    }
                  : item,
              ),
            )
          }
          onReorder={ids =>
            saveConfig(
              ids.map((id, order) => ({
                ...config.find(item => item.id === id),
                order,
              })),
            )
          }
        />
      )}
    </SettingsSection>
  )
}
export default SidepanelSettings
