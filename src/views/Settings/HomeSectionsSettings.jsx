import {
  Checklist,
  ErrorOutline,
  FactCheck,
  FilterAlt,
  FolderOpen,
  Groups,
  Upcoming,
  WavingHand,
} from '@mui/icons-material'
import { Box, Button, Option, Select } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DEFAULT_HOME_SECTIONS_CONFIG,
  getHomeSectionsConfig,
  getHomeTaskScope,
  saveHomeSectionsConfig,
  saveHomeTaskScope,
} from '../../utils/HomeSectionsConfig'
import SettingsLayout from './SettingsLayout'
import SettingsReorderList from './SettingsReorderList'
import SettingsRow, { SettingsRows } from './SettingsRow'
import SettingsSection from './SettingsSection'

const ICONS = {
  WavingHand: <WavingHand />,
  Checklist: <Checklist />,
  Groups: <Groups />,
  FactCheck: <FactCheck />,
  ErrorOutline: <ErrorOutline />,
  Upcoming: <Upcoming />,
  FilterAlt: <FilterAlt />,
  FolderOpen: <FolderOpen />,
}

const HomeSectionsSettings = () => {
  const { t } = useTranslation('settings')
  const [taskScope, setTaskScope] = useState(getHomeTaskScope)
  const [config, setConfig] = useState(() =>
    [...getHomeSectionsConfig()].sort((a, b) => a.order - b.order),
  )
  const saveConfig = newConfig => {
    setConfig(newConfig)
    saveHomeSectionsConfig(newConfig)
  }

  return (
    <SettingsLayout title={t('homeSections.title')}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <SettingsRows>
          <SettingsRow
            id='home-task-scope'
            title={t('homeSections.taskScope.label')}
          >
            <Select
              value={taskScope}
              onChange={(_, scope) => {
                if (!scope) return
                setTaskScope(scope)
                saveHomeTaskScope(scope)
              }}
              slotProps={{
                button: { 'aria-label': t('homeSections.taskScope.label') },
              }}
            >
              <Option value='mine'>
                {t('homeSections.taskScope.myTasks')}
              </Option>
              <Option value='everyone'>
                {t('homeSections.taskScope.allCircleTasks')}
              </Option>
            </Select>
          </SettingsRow>
        </SettingsRows>
        <SettingsSection
          title={t('homeSections.sectionsTitle')}
          action={
            <Button
              variant='plain'
              color='neutral'
              size='sm'
              onClick={() => saveConfig(DEFAULT_HOME_SECTIONS_CONFIG)}
            >
              {t('homeSections.resetToDefaults')}
            </Button>
          }
        >
          <SettingsReorderList
            id='home-sections'
            items={config.map(item => ({
              ...item,
              label: t(`homeSections.sections.${item.id}.name`, item.name),
              icon: ICONS[item.iconName] || <Groups />,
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
        </SettingsSection>
      </Box>
    </SettingsLayout>
  )
}

export default HomeSectionsSettings
