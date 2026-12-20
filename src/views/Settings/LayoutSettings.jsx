import {
  Archive,
  Checklist,
  FilterAlt,
  FolderOpen,
  History,
  ListAlt,
  SearchRounded,
  SettingsOutlined,
  SpaceDashboard,
  Toll,
  Widgets,
} from '@mui/icons-material'
import { Box, Button, Switch } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import {
  BOTTOM_NAV_ITEM_POOL,
  DEFAULT_BOTTOM_NAV_CONFIG,
  getBottomNavConfig,
  getBottomNavHideLabels,
  isMobileBottomNavEligible,
  MAX_BOTTOM_NAV_ITEMS,
  saveBottomNavConfig,
  saveBottomNavHideLabels,
} from '../../utils/BottomNavConfig'
import {
  DEFAULT_VIEW_OPTIONS,
  getDefaultView,
  saveDefaultView,
} from '../../utils/DefaultViewConfig'
import {
  setSinglePageTaskEditor,
  useSinglePageTaskEditor,
} from '../../utils/TaskEditorPreferences'
import SettingsLayout from './SettingsLayout'
import SettingsReorderList from './SettingsReorderList'
import SettingsRow, { SettingsRows } from './SettingsRow'
import SettingsSection from './SettingsSection'
import SettingsSegmented from './SettingsSegmented'
import SidepanelSettings from './SidepanelSettings'

const ICONS = {
  SpaceDashboard: <SpaceDashboard />,
  Checklist: <Checklist />,
  SearchRounded: <SearchRounded />,
  Archive: <Archive />,
  Widgets: <Widgets />,
  ListAlt: <ListAlt />,
  FolderOpen: <FolderOpen />,
  FilterAlt: <FilterAlt />,
  History: <History />,
  Toll: <Toll />,
  SettingsOutlined: <SettingsOutlined />,
}

const LayoutSettings = () => {
  const { t } = useTranslation(['settings', 'common'])
  const singlePageTaskEditor = useSinglePageTaskEditor()
  const isMobile = useResponsiveQuery('mobile')
  const bottomNavEligible = isMobileBottomNavEligible(isMobile)
  const hasSidepanel = useResponsiveQuery('largeUp')
  const [defaultView, setDefaultView] = useState(getDefaultView)
  const [config, setConfig] = useState(() =>
    [...getBottomNavConfig()].sort((a, b) => a.order - b.order),
  )
  const [hideLabels, setHideLabels] = useState(getBottomNavHideLabels)
  const enabledCount = config.filter(item => item.enabled).length
  const labelFor = item =>
    t(`common:${item.translationKey}`, {
      defaultValue: item.translationDefault,
    })

  const saveConfig = newConfig => {
    setConfig(newConfig)
    saveBottomNavConfig(newConfig)
  }
  const handleToggleEnabled = (id, enabled) => {
    if (enabled && enabledCount >= MAX_BOTTOM_NAV_ITEMS) return
    saveConfig(
      config.map(item => (item.id === id ? { ...item, enabled } : item)),
    )
  }
  const navItems = config.flatMap(item => {
    const poolItem = BOTTOM_NAV_ITEM_POOL.find(entry => entry.id === item.id)
    return poolItem
      ? [
          {
            ...item,
            label: labelFor(poolItem),
            icon: ICONS[poolItem.iconName],
            disabled: !item.enabled && enabledCount >= MAX_BOTTOM_NAV_ITEMS,
          },
        ]
      : []
  })

  return (
    <SettingsLayout title={t('layout.title')}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <SettingsRows>
          <SettingsRow title={t('layout.defaultView.title')}>
            <SettingsSegmented
              label={t('layout.defaultView.title')}
              name='default-view'
              value={defaultView}
              onChange={value => {
                setDefaultView(value)
                saveDefaultView(value)
              }}
              options={DEFAULT_VIEW_OPTIONS.map(option => ({
                value: option,
                label: t(`layout.defaultView.options.${option}.name`),
              }))}
            />
          </SettingsRow>
          <SettingsRow
            id='single-page-editor'
            title={t('layout.taskEditor.singlePage')}
            hint={t('layout.taskEditor.title')}
          >
            <Switch
              checked={singlePageTaskEditor}
              onChange={event => setSinglePageTaskEditor(event.target.checked)}
              color={singlePageTaskEditor ? 'primary' : 'neutral'}
              slotProps={{
                input: {
                  'aria-labelledby': 'single-page-editor',
                  'aria-describedby': 'single-page-editor-hint',
                },
              }}
            />
          </SettingsRow>
        </SettingsRows>

        {/* No preview: the real bar is on screen and updates as you edit. */}
        {bottomNavEligible && (
          <SettingsSection
            title={t('layout.bottomNav.title')}
            description={t(
              enabledCount >= MAX_BOTTOM_NAV_ITEMS
                ? 'layout.bottomNav.limitHint'
                : 'layout.bottomNav.selectedCount',
              { count: enabledCount, max: MAX_BOTTOM_NAV_ITEMS },
            )}
            action={
              <Button
                variant='plain'
                color='neutral'
                size='sm'
                onClick={() => saveConfig(DEFAULT_BOTTOM_NAV_CONFIG)}
              >
                {t('layout.bottomNav.resetToDefaults')}
              </Button>
            }
          >
            <SettingsRows flush>
              <SettingsRow
                id='hide-nav-labels'
                title={t('layout.bottomNav.hideLabels.title')}
              >
                <Switch
                  checked={hideLabels}
                  onChange={event => {
                    setHideLabels(event.target.checked)
                    saveBottomNavHideLabels(event.target.checked)
                  }}
                  color={hideLabels ? 'primary' : 'neutral'}
                  slotProps={{
                    input: { 'aria-labelledby': 'hide-nav-labels' },
                  }}
                />
              </SettingsRow>
              <SettingsReorderList
                id='bottom-nav-items'
                items={navItems}
                onToggle={handleToggleEnabled}
                onReorder={ids =>
                  saveConfig(
                    ids.map((id, order) => ({
                      ...config.find(item => item.id === id),
                      order,
                    })),
                  )
                }
              />
            </SettingsRows>
          </SettingsSection>
        )}
        {hasSidepanel && <SidepanelSettings />}
      </Box>
    </SettingsLayout>
  )
}
export default LayoutSettings
