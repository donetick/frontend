import { MoreVert, VisibilityOff } from '@mui/icons-material'
import { Box, Dropdown, IconButton, Menu, MenuButton, MenuItem } from '@mui/joy'
import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useImpersonateUser } from '../../contexts/ImpersonateUserContext'
import { TaskSidePaneContext } from '../../contexts/TaskSidePaneContext'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useUserProfile } from '../../queries/UserQueries'
import {
  DEFAULT_SIDEPANEL_CONFIG,
  getSidepanelConfig,
  getSidepanelHidden,
  resetSidepanelConfig,
  saveSidepanelConfig,
  saveSidepanelHidden,
} from '../../utils/SidepanelConfig'
import CalendarCard from '../components/CalendarCard'
import InlineLayoutEditor from '../components/InlineLayoutEditor'
import ActivitiesCard from './ActivitesCard'
import SmartInsightsCard from './SmartInsightsCard'
import TasksByAssigneeCard from './TasksByAssigneeCard'
import UserSwitcher from './UserSwitcher'

const PANEL_WIDTH = 320

const Sidepanel = ({
  allChores,
  applyTempFilter,
  chores,
  clearTempFilter,
  tempFilter,
}) => {
  const isLargeScreen = useResponsiveQuery('largeUp')
  const taskPaneOpen = useContext(TaskSidePaneContext)
  const { t } = useTranslation('settings')
  const { data: userProfile } = useUserProfile()
  const { impersonatedUser } = useImpersonateUser()
  const currentUserId = impersonatedUser?.userId || userProfile?.id
  const [editingLayout, setEditingLayout] = useState(false)
  const [sidepanelConfig, setSidepanelConfig] = useState(getSidepanelConfig)
  const [sidepanelHidden, setSidepanelHidden] = useState(getSidepanelHidden)

  useEffect(() => {
    const handleConfigChange = () => {
      setSidepanelConfig(getSidepanelConfig())
      setSidepanelHidden(getSidepanelHidden())
    }

    window.addEventListener('sidepanelConfigChanged', handleConfigChange)
    return () => {
      window.removeEventListener('sidepanelConfigChanged', handleConfigChange)
    }
  }, [])

  const isFilterActive = filter =>
    JSON.stringify(tempFilter?.conditions) === JSON.stringify(filter.conditions)
  // Rows that filter the list; pressing the active one clears it again.
  const filterProps = {
    chores: allChores,
    currentUserId,
    isFilterActive,
    onToggleFilter: (filter, meta) =>
      isFilterActive(filter)
        ? clearTempFilter()
        : applyTempFilter(filter, meta),
  }

  const renderCard = ({ id }) => {
    switch (id) {
      case 'welcome':
        return <UserSwitcher key={id} />
      case 'smartInsights':
        return <SmartInsightsCard key={id} {...filterProps} />
      case 'assignees':
        return <TasksByAssigneeCard key={id} {...filterProps} />
      case 'calendar':
        return <CalendarCard key={id} chores={chores} />
      case 'activities':
        return <ActivitiesCard key={id} />
      default:
        return null
    }
  }

  if (!isLargeScreen || taskPaneOpen || sidepanelHidden) {
    return null
  }

  const cards = sidepanelConfig
    .filter(item => DEFAULT_SIDEPANEL_CONFIG.some(card => card.id === item.id))
    .sort((a, b) => a.order - b.order)

  return (
    <Box
      component='aside'
      aria-label={t('layout.sidepanel.title')}
      sx={{
        alignSelf: 'flex-start',
        boxSizing: 'border-box',
        flexShrink: 0,
        // Stays in view next to a long list, and scrolls on its own when it
        // is taller than the window.
        maxHeight: '100dvh',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        pb: 3,
        position: 'sticky',
        // Room for the rows' hover background, which the scroll box would clip.
        px: 2,
        me: 2,
        pt: 3,
        scrollbarWidth: 'thin',
        top: 0,
        width: PANEL_WIDTH + 32,
        // The first one lines up with the list's search bar.
        '& > section:first-of-type': { mt: 0 },
      }}
    >
      {editingLayout ? (
        <InlineLayoutEditor
          title={t('layout.inline.editSidepanel')}
          items={cards}
          getName={item => t(`sidepanel.cards.${item.id}.name`, item.name)}
          renderPreview={renderCard}
          onDone={() => setEditingLayout(false)}
          onReset={resetSidepanelConfig}
          onSave={items =>
            saveSidepanelConfig([
              ...items,
              ...sidepanelConfig.filter(
                item => !cards.some(card => card.id === item.id),
              ),
            ])
          }
        />
      ) : (
        <>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 3 }}>
            <Dropdown>
              <MenuButton
                slots={{ root: IconButton }}
                slotProps={{
                  root: {
                    size: 'sm',
                    variant: 'plain',
                    color: 'neutral',
                    'aria-label': t('layout.inline.sidepanelMenu'),
                  },
                }}
              >
                <MoreVert />
              </MenuButton>
              <Menu placement='bottom-end'>
                <MenuItem onClick={() => setEditingLayout(true)}>
                  {t('layout.inline.editSidepanel')}
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    setSidepanelHidden(true)
                    saveSidepanelHidden(true)
                  }}
                >
                  <VisibilityOff />
                  {t('layout.inline.hideSidepanel')}
                </MenuItem>
              </Menu>
            </Dropdown>
          </Box>
          {cards.filter(item => item.enabled && !item.removed).map(renderCard)}
        </>
      )}
    </Box>
  )
}

export default Sidepanel
