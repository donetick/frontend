import {
  CalendarMonth,
  History,
  Person,
  SupervisorAccount,
  TrendingUp,
  WavingHand,
} from '@mui/icons-material'
import { Box, Button, Switch, Typography } from '@mui/joy'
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

const ICONS = {
  SupervisorAccount: <SupervisorAccount />,
  TrendingUp: <TrendingUp />,
  WavingHand: <WavingHand />,
  Person: <Person />,
  CalendarMonth: <CalendarMonth />,
  History: <History />,
}

// Composed into LayoutSettings, which supplies the desktop-only section.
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
    <Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          mb: 2.5,
          pb: 2.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography level='title-sm' id='sidepanel-hidden-label'>
            {t('sidepanel.hidden.title')}
          </Typography>
          <Typography
            level='body-sm'
            textColor='text.secondary'
            id='sidepanel-hidden-description'
            sx={{ mt: 0.5 }}
          >
            {t('sidepanel.hidden.description')}
          </Typography>
        </Box>
        <Switch
          checked={!hidden}
          onChange={event => {
            const nextHidden = !event.target.checked
            setHidden(nextHidden)
            saveSidepanelHidden(nextHidden)
          }}
          color={!hidden ? 'primary' : 'neutral'}
          slotProps={{
            input: {
              'aria-labelledby': 'sidepanel-hidden-label',
              'aria-describedby': 'sidepanel-hidden-description',
            },
          }}
          sx={{ flexShrink: 0 }}
        />
      </Box>
      <Box sx={{ opacity: hidden ? 0.5 : 1 }} inert={hidden ? '' : undefined}>
        <Typography level='body-xs' textColor='text.tertiary' sx={{ mb: 1 }}>
          {t('layout.reorderHint')}
        </Typography>
        <SettingsReorderList
          id='sidepanel-cards'
          items={config.map(item => ({
            ...item,
            label: t(`sidepanel.cards.${item.id}.name`, item.name),
            description: t(
              `sidepanel.cards.${item.id}.description`,
              item.description,
            ),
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
        <Button
          variant='plain'
          color='neutral'
          size='sm'
          onClick={() => saveConfig(DEFAULT_SIDEPANEL_CONFIG)}
          sx={{ mt: 2 }}
        >
          {t('sidepanel.resetToDefaults')}
        </Button>
      </Box>
    </Box>
  )
}
export default SidepanelSettings
