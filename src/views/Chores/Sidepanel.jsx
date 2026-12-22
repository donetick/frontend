import { MoreVert, VisibilityOff } from '@mui/icons-material'
import {
  Box,
  Dropdown,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  Sheet,
} from '@mui/joy'
import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { TaskSidePaneContext } from '../../contexts/TaskSidePaneContext'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useChoresHistory } from '../../queries/ChoreQueries'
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
  const [editingLayout, setEditingLayout] = useState(false)
  const [sidepanelConfig, setSidepanelConfig] = useState(getSidepanelConfig)
  const [sidepanelHidden, setSidepanelHidden] = useState(getSidepanelHidden)
  const { data: choresHistory } = useChoresHistory(7, true)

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

  const renderCard = cardConfig => {
    switch (cardConfig.id) {
      case 'welcome':
        return <UserSwitcher key='welcome' chores={chores} />
      case 'smartInsights':
        return (
          <SmartInsightsCard
            key='smartInsights'
            chores={allChores || chores}
            applyTempFilter={applyTempFilter}
            clearTempFilter={clearTempFilter}
            tempFilter={tempFilter}
          />
        )
      case 'assignees':
        return <TasksByAssigneeCard key='assignees' chores={chores} />
      case 'calendar':
        return (
          <Sheet
            key='calendar'
            variant='plain'
            sx={{
              my: 1,
              p: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              mr: 10,
              justifyContent: 'space-between',
              boxShadow: 'sm',
              borderRadius: 20,
              width: '315px',
            }}
          >
            <Box
              sx={{ width: '100%', overflowY: 'hidden', overflowX: 'hidden' }}
            >
              <CalendarCard chores={chores} />
            </Box>
          </Sheet>
        )
      case 'activities':
        return (
          <ActivitiesCard
            key='activities'
            chores={chores}
            choreHistory={choresHistory}
          />
        )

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
    <Box sx={{ width: 315, flexShrink: 0, mr: 10 }}>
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
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 0.5 }}>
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
