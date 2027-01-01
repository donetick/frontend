import { ChevronRight, EventAvailable } from '@mui/icons-material'
import { Box, Button, Container, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useNavigate } from 'react-router-dom'

import EmptyState from '../../components/common/EmptyState'
import PageHeader from '../../components/PageHeader'
import { viewportMedia } from '../../constants/responsive'
import { useImpersonateUser } from '../../contexts/ImpersonateUserContext'
import { useChores } from '../../queries/ChoreQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { buildAgenda } from '../../utils/Agenda'
import { getSafeBottomPadding } from '../../utils/SafeAreaUtils'
import ChoreModals from '../Chores/components/ChoreModals'
import MultiSelectToolbar from '../Chores/components/MultiSelectToolbar'
import { useCatchUp } from '../Chores/hooks/useCatchUp'
import { useChoreActions } from '../Chores/hooks/useChoreActions'
import { useChoreModals } from '../Chores/hooks/useChoreModals'
import { useKeyboardShortcuts } from '../Chores/hooks/useKeyboardShortcuts'
import { useMultiSelect } from '../Chores/hooks/useMultiSelect'
import TaskInput from '../components/AddTaskModal'
import LoadingComponent from '../components/Loading'
import CaptureBar from '../Home/components/CaptureBar'
import HomeChoreList from '../Home/components/HomeChoreList'
import { useLabels } from '../Labels/LabelQueries'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import { useProjects } from '../Projects/ProjectQueries'

// Room for the fixed capture bar below the last card.
const CAPTURE_CLEARANCE = 11

const sectionHeaderSx = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 1,
  mb: 1,
}

const CatchUpButton = props => (
  <Button size='sm' variant='soft' sx={{ minHeight: 44 }} {...props} />
)

/**
 * What the user themselves has to do, by day. Overview answers the same
 * question for the whole circle and only previews it; this is the full list.
 */
const AgendaView = ({ days }) => {
  const { t } = useTranslation(['common', 'chores'])
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { showError, showSuccess, showUndo, showWarning } = useNotification()
  const { impersonatedUser } = useImpersonateUser()
  const {
    data: userProfile,
    error: userProfileError,
    isLoading: profileLoading,
  } = useUserProfile()
  const { data: membersData } = useCircleMembers()
  const { data: userLabels = [] } = useLabels()
  const { data: projects = [] } = useProjects()
  const {
    data: choresData,
    isError: choresError,
    isLoading: choresLoading,
    refetch: refetchChores,
  } = useChores()

  const [captureOpen, setCaptureOpen] = useState(false)
  const [captureMode, setCaptureMode] = useState(null)
  const [confirmModelConfig, setConfirmModelConfig] = useState({})

  // An optimistic copy, so an action taken here updates the row immediately.
  // The query stays the source of truth and re-syncs below.
  const [chores, setChores] = useState(() => choresData?.res || [])
  useEffect(() => {
    if (choresData?.res) setChores(choresData.res)
  }, [choresData?.res])

  // Tasks slip into overdue, and the day rolls over, while this stays open.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const interval = setInterval(refresh, 60 * 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const {
    bulkMenuAnchor,
    clearSelection,
    closeBulkMenu,
    enterMultiSelectWithChore,
    getSelectedChoresData,
    getSelectionSummary,
    isMultiSelectMode,
    openBulkMenu,
    selectAllVisibleChores,
    selectChoreByClick,
    selectedChores,
    toggleChoreSelection,
    toggleMultiSelectMode,
  } = useMultiSelect()

  const { activeModal, closeModal, modalChore, openModal } = useChoreModals()
  const {
    handleAssigneeChange,
    handleBulkArchive,
    handleBulkAssignee,
    handleBulkComplete,
    handleBulkDelete,
    handleBulkDueDate,
    handleBulkLabels,
    handleBulkMoveToProject,
    handleBulkPriority,
    handleBulkSkip,
    handleChangeDueDate,
    handleChoreAction,
    handleCompleteWithNote,
    handleCompleteWithPastDate,
    handleNudge,
  } = useChoreActions({
    chores,
    clearSelection,
    closeModal,
    getSelectedChoresData,
    impersonatedUser,
    modalChore,
    openModal,
    refetchChores,
    setChores,
    setConfirmModelConfig,
    showError,
    showSuccess,
    showUndo,
    showWarning,
    userProfile,
  })

  const agenda = buildAgenda(chores, {
    days,
    now,
    userId: impersonatedUser?.userId || userProfile?.id,
  })
  const catchUp = useCatchUp({
    ActionButton: CatchUpButton,
    chores,
    disabled: isMultiSelectMode,
    members: membersData?.res,
    overdue: agenda.overdue,
    userId: userProfile?.id,
  })
  const dayTitle = ({ date, offset }) => {
    if (offset === 0) return t('agenda.today')
    if (offset === 1) return t('agenda.tomorrow')
    return moment(date).format('dddd')
  }
  const isToday = days === 1
  const sections = [
    // Today only counts these, in the link below; the 7 day view lists them.
    !isToday && {
      chores: agenda.overdue,
      color: 'danger.plainColor',
      key: 'overdue',
      title: t('agenda.overdue'),
    },
    ...agenda.days.map(day => ({
      chores: day.chores,
      key: `day-${day.offset}`,
      title: dayTitle(day),
    })),
  ].filter(section => section && section.chores.length > 0)
  const visibleChores = sections.flatMap(section => section.chores)

  const { showKeyboardShortcuts } = useKeyboardShortcuts({
    choreSections: sections.map(section => ({ content: section.chores })),
    filteredChores: visibleChores,
    handlers: {
      onBulkComplete: handleBulkComplete,
      onBulkDelete: handleBulkDelete,
      onClearSelection: clearSelection,
      onEnableMultiSelectAndSelectAll: () => {
        toggleMultiSelectMode()
        selectAllVisibleChores(visibleChores)
      },
      onNavigateToArchived: () => navigate('/archived'),
      onSelectAll: () => selectAllVisibleChores(visibleChores),
      onShowMessage: showSuccess,
      onToggleMultiSelect: toggleMultiSelectMode,
    },
    isMultiSelectMode,
    openChoreSections: sections.map(() => true),
    searchFilter: 'All',
    searchTerm: '',
    selectedChores,
  })

  // The auth flow owns signed-out navigation, including logout cleanup.
  if (!localStorage.getItem('token')) return null

  if ((userProfileError && !userProfile) || (choresError && !choresData)) {
    return (
      <Container maxWidth='md'>
        <EmptyState
          variant='error'
          fullHeight
          title={t('chores:empty.errorTitle')}
          description={t('chores:empty.errorDescription')}
          primaryAction={{
            label: t('chores:empty.errorAction'),
            onClick: () => {
              refetchChores()
              queryClient.invalidateQueries({ queryKey: ['userProfile'] })
            },
          }}
        />
      </Container>
    )
  }

  if (profileLoading || choresLoading) return <LoadingComponent />

  return (
    <Container
      maxWidth='md'
      sx={{
        pb: getSafeBottomPadding(CAPTURE_CLEARANCE),
        pt: 1,
        px: { xs: 2, sm: 3 },
        [viewportMedia.mobile]: {
          pb: getSafeBottomPadding(CAPTURE_CLEARANCE + 7),
        },
      }}
    >
      <PageHeader />

      {isToday && agenda.overdue.length > 0 && (
        <Box sx={{ ...sectionHeaderSx, flexWrap: 'wrap' }}>
          <Button
            component={RouterLink}
            to='/upcoming'
            color='danger'
            size='sm'
            variant='soft'
            endDecorator={<ChevronRight className='rtl-flip' />}
            sx={{ minHeight: 44 }}
          >
            {t('agenda.overdueEarlier', { count: agenda.overdue.length })}
          </Button>
          {catchUp.action}
        </Box>
      )}

      {sections.length === 0 && (
        <EmptyState
          icon={<EventAvailable />}
          title={t(
            isToday ? 'agenda.emptyToday.title' : 'agenda.emptyUpcoming.title',
          )}
          description={t(
            isToday
              ? 'agenda.emptyToday.description'
              : 'agenda.emptyUpcoming.description',
          )}
          primaryAction={
            isToday
              ? { label: t('agenda.viewUpcoming'), to: '/upcoming' }
              : { label: t('agenda.viewTasks'), to: '/chores' }
          }
        />
      )}

      {sections.map(section => (
        <Box component='section' key={section.key} sx={{ mb: 2.5 }}>
          <Box sx={sectionHeaderSx}>
            <Typography
              component='h2'
              level='title-sm'
              textColor={section.color}
              endDecorator={
                <Typography level='body-xs' textColor='text.tertiary'>
                  {section.chores.length}
                </Typography>
              }
            >
              {section.title}
            </Typography>
            {section.key === 'overdue' && catchUp.action}
          </Box>
          <HomeChoreList
            chores={section.chores}
            performers={membersData?.res || []}
            selection={{
              isMultiSelectMode,
              onLongPressChore: enterMultiSelectWithChore,
              // Shift+click reaches across days, not just within one.
              onModifierClickChore: (choreId, isRange) =>
                selectChoreByClick(choreId, isRange, visibleChores),
              onOpenBulkMenu: openBulkMenu,
              selectedChores,
              toggleChoreSelection,
            }}
            onAction={handleChoreAction}
            userProfile={userProfile}
          />
        </Box>
      ))}

      {catchUp.sheet}
      <MultiSelectToolbar
        isVisible={isMultiSelectMode}
        menuAnchor={bulkMenuAnchor}
        onMenuClose={closeBulkMenu}
        selectedCount={selectedChores.size}
        onSelectAll={() => selectAllVisibleChores(visibleChores)}
        selectAllDisabled={selectedChores.size === visibleChores.length}
        onClear={clearSelection}
        onComplete={handleBulkComplete}
        onSkip={handleBulkSkip}
        onArchive={handleBulkArchive}
        onDelete={handleBulkDelete}
        onMoveToProject={handleBulkMoveToProject}
        onSetDueDate={handleBulkDueDate}
        onSetAssignee={handleBulkAssignee}
        onSetPriority={handleBulkPriority}
        onToggleLabel={handleBulkLabels}
        selectionSummary={
          isMultiSelectMode ? getSelectionSummary(chores) : null
        }
        members={membersData?.res || []}
        labels={userLabels}
        projects={projects}
        showKeyboardShortcuts={showKeyboardShortcuts}
      />

      {/* The selection toolbar takes the same spot. */}
      {!isMultiSelectMode && (
        <CaptureBar
          onCapture={mode => {
            setCaptureMode(mode)
            setCaptureOpen(true)
          }}
        />
      )}
      {captureOpen && (
        <TaskInput
          isModalOpen={captureOpen}
          initialMode={captureMode}
          onChoreUpdate={() =>
            queryClient.invalidateQueries({ queryKey: ['chores'] })
          }
          onClose={() => {
            setCaptureOpen(false)
            setCaptureMode(null)
            queryClient.invalidateQueries({ queryKey: ['chores'] })
          }}
        />
      )}

      {/* The task menu's reschedule, reassign and note flows open these. */}
      <ChoreModals
        activeModal={activeModal}
        modalChore={modalChore}
        membersData={membersData}
        onChangeDueDate={handleChangeDueDate}
        onCompleteWithPastDate={handleCompleteWithPastDate}
        onAssigneeChange={handleAssigneeChange}
        onCompleteWithNote={handleCompleteWithNote}
        onNudge={handleNudge}
        onClose={closeModal}
      />
      {confirmModelConfig?.isOpen && (
        <ConfirmationModal config={confirmModelConfig} />
      )}
    </Container>
  )
}

AgendaView.propTypes = { days: PropTypes.number.isRequired }

export default AgendaView
