import {
  AddTask,
  Check,
  GroupAdd,
  PeopleOutline,
  Tune,
} from '@mui/icons-material'
import { Box, Button, Container, Sheet, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import EmptyState from '../../components/common/EmptyState'
import PageActions from '../../components/PageActions'
import PageHeader from '../../components/PageHeader'
import { viewportMedia } from '../../constants/responsive'
import { useImpersonateUser } from '../../contexts/ImpersonateUserContext'
import { TEMPLATE_ENTRY_POINT } from '../../data/taskTemplates'
import { useChores } from '../../queries/ChoreQueries'
import { useResource } from '../../queries/ResourceQueries'
import { useNotification } from '../../service/NotificationProvider'
import { ChoreSorter } from '../../utils/Chores'
import {
  DEFAULT_HOME_SECTIONS_CONFIG,
  getHomeSectionsConfig,
  getHomeTaskScope,
  resetHomeSectionsConfig,
  saveHomeSectionsConfig,
  saveHomeTaskScope,
} from '../../utils/HomeSectionsConfig'
import { getSafeBottomPadding } from '../../utils/SafeAreaUtils'
import AwayLine from '../Away/AwayLine'
import ChoreModals from '../Chores/components/ChoreModals'
import { useChoreActions } from '../Chores/hooks/useChoreActions'
import { useChoreModals } from '../Chores/hooks/useChoreModals'
import TaskInput from '../components/AddTaskModal'
import InlineLayoutEditor from '../components/InlineLayoutEditor'
import LoadingComponent from '../components/Loading'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import CaptureBar from './components/CaptureBar'
import CircleStrip from './components/CircleStrip'
import FilterStrip from './components/FilterStrip'
import HomeChoreList from './components/HomeChoreList'
import ProjectStrip from './components/ProjectStrip'
import TriageRow from './components/TriageRow'
import useHomeSummary from './useHomeSummary'

// Home has no multi-select, so the bulk half of useChoreActions is inert.
const NO_SELECTION = () => []
const NOOP = () => {}

// Same reasoning as Next up: a queue, not a list. The section header links to
// the full pending-approval filter once there are more.
const REVIEW_LIMIT = 3

// Enough room under the last section that the fixed capture bar never covers
// a tappable card.
const CAPTURE_CLEARANCE = 11

const SectionHeader = ({ action, actionTo, title }) => (
  <Box
    sx={{
      alignItems: 'baseline',
      display: 'flex',
      gap: 2,
      justifyContent: 'space-between',
      mb: 1.25,
      mt: 2.25,
    }}
  >
    <Typography level='title-sm' sx={{ letterSpacing: '0.01em' }}>
      {title}
    </Typography>
    {action && (
      <Typography
        component={Link}
        to={actionTo}
        level='body-xs'
        sx={{
          color: 'primary.plainColor',
          fontWeight: 550,
          textDecoration: 'none',
          '&:hover': { textDecoration: 'underline' },
        }}
      >
        {action}
      </Typography>
    )}
  </Box>
)

SectionHeader.propTypes = {
  action: PropTypes.string,
  actionTo: PropTypes.string,
  title: PropTypes.string.isRequired,
}

const INVITE_DISMISSED_KEY = 'homeInviteDismissed'

const HomeActions = ({ onCustomizeLayout, taskScope }) => {
  const { t } = useTranslation(['common', 'settings'])

  return (
    <PageActions
      title={t('actions')}
      panels={{
        taskScope: {
          title: t('settings:homeSections.taskScope.title'),
          items: [
            {
              key: 'mine',
              label: t('settings:homeSections.taskScope.myTasks'),
              selected: taskScope === 'mine',
              endDecorator: taskScope === 'mine' && <Check fontSize='small' />,
              onClick: () => saveHomeTaskScope('mine'),
            },
            {
              key: 'everyone',
              label: t('settings:homeSections.taskScope.allCircleTasks'),
              selected: taskScope === 'everyone',
              endDecorator: taskScope === 'everyone' && (
                <Check fontSize='small' />
              ),
              onClick: () => saveHomeTaskScope('everyone'),
            },
          ],
        },
      }}
      actions={[
        {
          key: 'customize',
          icon: <Tune />,
          label: t('home.customize.action'),
          onClick: onCustomizeLayout,
        },
        {
          key: 'taskScope',
          icon: <PeopleOutline />,
          label: t('settings:homeSections.taskScope.title'),
          panel: 'taskScope',
        },
      ]}
    />
  )
}

HomeActions.propTypes = {
  onCustomizeLayout: PropTypes.func.isRequired,
  taskScope: PropTypes.oneOf(['mine', 'everyone']).isRequired,
}

/**
 * The app's front door. It answers one question — what needs me, and what
 * should I do next — and everything below the fold is context that has to earn
 * its place: a section with nothing to say does not render at all.
 *
 * The full task list still lives at /chores; this screen is deliberately not a
 * second copy of it.
 */
const HomeView = () => {
  const { t } = useTranslation(['common', 'settings'])
  const queryClient = useQueryClient()
  const { showError, showSuccess, showUndo, showWarning } = useNotification()
  const { impersonatedUser } = useImpersonateUser()

  const [editingLayout, setEditingLayout] = useState(false)
  const [captureOpen, setCaptureOpen] = useState(false)
  const [captureMode, setCaptureMode] = useState(null)
  const [confirmModelConfig, setConfirmModelConfig] = useState({})

  const {
    data: choresData,
    isError: choresError,
    isLoading: choresLoading,
    refetch: refetchChores,
  } = useChores()

  // Home holds the same optimistic list the task list holds, so an action
  // taken here disappears from the row immediately instead of waiting on a
  // refetch. The query stays the source of truth and re-syncs below.
  const [chores, setChores] = useState(() =>
    [...(choresData?.res || [])].sort(ChoreSorter),
  )
  useEffect(() => {
    if (!choresData?.res) return
    setChores([...choresData.res].sort(ChoreSorter))
  }, [choresData?.res])

  const [taskScope, setTaskScope] = useState(getHomeTaskScope)
  const { data: resource } = useResource()
  const [isInviteDismissed, setIsInviteDismissed] = useState(
    () => localStorage.getItem(INVITE_DISMISSED_KEY) === 'true',
  )

  const {
    circle,
    dueToday,
    filterPulse,
    hasAnyTask,
    isLoading,
    membersData,
    needsReview,
    nextUp,
    nextUpFallback,
    overdue,
    overduePreview,
    projectPulse,
    unplanned,
    upcoming,
    userProfile,
    userProfileError,
    verdict,
  } = useHomeSummary(chores, {
    scope: taskScope,
    userId: impersonatedUser?.userId,
  })

  // Reread on every mount and whenever the settings page saves a change, so
  // Home reflects a reorder/hide without needing a full app reload.
  const [sectionsConfig, setSectionsConfig] = useState(getHomeSectionsConfig)
  useEffect(() => {
    const onConfigChanged = () => {
      setSectionsConfig(getHomeSectionsConfig())
      setTaskScope(getHomeTaskScope())
    }
    window.addEventListener('homeSectionsConfigChanged', onConfigChanged)
    return () =>
      window.removeEventListener('homeSectionsConfigChanged', onConfigChanged)
  }, [])
  const sections = sectionsConfig
    .filter(item =>
      DEFAULT_HOME_SECTIONS_CONFIG.some(section => section.id === item.id),
    )
    .sort((a, b) => a.order - b.order)
  const saveLayout = items =>
    saveHomeSectionsConfig([
      ...items,
      ...sectionsConfig.filter(
        item => !sections.some(section => section.id === item.id),
      ),
    ])

  const { activeModal, closeModal, modalChore, openModal } = useChoreModals()

  // Every task action on Home runs through the task list's own pipeline, so
  // complete, approve, skip, reschedule, nudge and delete behave identically
  // on both screens — including their undo and their offline queueing.
  const {
    handleAssigneeChange,
    handleChangeDueDate,
    handleChoreAction,
    handleCompleteWithNote,
    handleCompleteWithPastDate,
    handleNudge,
  } = useChoreActions({
    chores,
    clearSelection: NOOP,
    closeModal,
    getSelectedChoresData: NO_SELECTION,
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

  const openCapture = mode => {
    setCaptureMode(mode)
    setCaptureOpen(true)
  }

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

  if (isLoading || choresLoading) return <LoadingComponent />

  const performers = membersData?.res || []
  const currentMember = performers.find(
    member => member.userId === (impersonatedUser?.userId || userProfile?.id),
  )
  const canReviewTasks =
    currentMember?.role === 'admin' || currentMember?.role === 'manager'
  const showClearState =
    nextUp.length === 0 &&
    nextUpFallback.length === 0 &&
    overduePreview.length === 0
  // `late` and `today` have no body: their headline now states the actual
  // actionable count directly, and TriageRow right below itemizes the rest,
  // so a secondary line would either repeat it or (as "Everything else is on
  // schedule" did) assert something the verdict cascade never checked.
  // i18next's `returnEmptyString: false` config means a `defaultValue: ''`
  // fallback would still print the raw key, so the lookup is skipped outright.
  const verdictBody =
    verdict.id === 'late' || verdict.id === 'today'
      ? ''
      : t(`home.verdict.${verdict.id}.body`, { count: verdict.count })

  const homeSections = {
    greeting: (
      <Box>
        <Typography
          level='h2'
          sx={{
            fontSize: 'clamp(1.5rem, 6vw, 1.75rem)',
            letterSpacing: '-0.028em',
            lineHeight: 1.15,
            textWrap: 'balance',
          }}
        >
          {t(`home.verdict.${verdict.id}.title`, { count: verdict.count })}
        </Typography>
        {verdictBody && (
          <Typography
            level='body-sm'
            textColor='text.secondary'
            sx={{ mt: 0.5 }}
          >
            {verdictBody}
          </Typography>
        )}
      </Box>
    ),
    glance: (
      <TriageRow
        comingUp={upcoming.length}
        dueToday={dueToday.length}
        needsReview={needsReview.length}
        overdue={overdue.length}
        taskScope={taskScope}
        unplanned={unplanned.length}
      />
    ),
    circle: circle.length > 0 && (
      <>
        <SectionHeader
          title={t('home.circle.title')}
          action={t('home.circle.action')}
          actionTo='/settings/circle'
        />
        <CircleStrip members={circle} />
      </>
    ),
    review: needsReview.length > 0 && (
      <>
        <SectionHeader
          title={
            canReviewTasks
              ? t('home.review.title')
              : t('home.review.pendingTitle', {
                  defaultValue: t('home.triage.needsReview'),
                })
          }
          action={t('home.review.action')}
          actionTo='/chores?filterId=pending-approval'
        />
        {/* The same card again — for a pending-approval task it renders
            approve / reject in the leading slot, so signing off happens
            here rather than one screen away. */}
        <HomeChoreList
          chores={needsReview.slice(0, REVIEW_LIMIT)}
          performers={performers}
          onAction={handleChoreAction}
          userProfile={userProfile}
        />
      </>
    ),
    overdue: overduePreview.length > 0 && (
      <>
        <SectionHeader
          title={t('home.overdue.title')}
          action={t('home.overdue.action')}
          actionTo={`/chores?filterId=home-overdue-${taskScope}`}
        />
        <HomeChoreList
          chores={overduePreview}
          performers={performers}
          onAction={handleChoreAction}
          userProfile={userProfile}
        />
      </>
    ),
    nextUp: (
      <>
        {nextUp.length > 0 && (
          <>
            <SectionHeader
              title={t('home.nextUp.title')}
              action={t('home.nextUp.action')}
              actionTo='/chores?filterId=due-next-two-days'
            />
            <HomeChoreList
              chores={nextUp}
              performers={performers}
              onAction={handleChoreAction}
              userProfile={userProfile}
            />
          </>
        )}

        {nextUp.length === 0 && nextUpFallback.length > 0 && (
          <>
            <SectionHeader
              title={t('home.nextUpFallback.title')}
              action={t('home.nextUpFallback.action')}
              actionTo='/chores?filterId=due-this-week'
            />
            <HomeChoreList
              chores={nextUpFallback}
              performers={performers}
              onAction={handleChoreAction}
              userProfile={userProfile}
            />
          </>
        )}

        {showClearState && (
          <Sheet
            variant='soft'
            sx={{
              borderRadius: 'lg',
              display: 'grid',
              gap: 0.5,
              mt: 3.5,
              px: 2,
              py: 2,
            }}
          >
            <Typography level='title-sm'>{t('home.clear.title')}</Typography>
            <Typography level='body-sm' textColor='text.secondary'>
              {t('home.clear.body')}
            </Typography>
            <Button
              component={Link}
              to='/chores'
              variant='plain'
              size='sm'
              sx={{ justifySelf: 'start', mt: 0.5, mx: -1 }}
            >
              {t('home.clear.action')}
            </Button>
          </Sheet>
        )}
      </>
    ),
    filters: filterPulse.length > 0 && (
      <>
        <SectionHeader
          title={t('home.filters.title')}
          action={t('home.filters.action')}
          actionTo='/filters'
        />
        <FilterStrip filters={filterPulse} />
      </>
    ),
    projects: projectPulse.length > 0 && (
      <>
        <SectionHeader
          title={t('home.projects.title')}
          action={t('home.projects.action')}
          actionTo='/projects'
        />
        <ProjectStrip projects={projectPulse} />
      </>
    ),
  }

  // Someone on their own is offered company again, from the day after they
  // signed up: setup doesn't ask anyone who answered "Just me".
  const offersInvite =
    !isInviteDismissed &&
    !resource?.single_circle_instance &&
    membersData?.res?.length === 1 &&
    moment().diff(userProfile?.created_at ?? userProfile?.createdAt, 'hours') >=
      24

  const dismissInvite = () => {
    localStorage.setItem(INVITE_DISMISSED_KEY, 'true')
    setIsInviteDismissed(true)
  }

  const renderSection = ({ id }) => {
    const isEmptyCircle = id === 'circle' && circle.length === 0
    if (id === 'greeting' || (hasAnyTask && !(isEmptyCircle && offersInvite))) {
      return homeSections[id]
    }
    if (isEmptyCircle) {
      return (
        <>
          <SectionHeader title={t('home.circle.title')} />
          <Sheet
            variant='soft'
            sx={{
              borderRadius: 'lg',
              display: 'grid',
              gap: 1,
              px: 2,
              py: 2,
            }}
          >
            <Typography level='title-sm'>
              {t('home.circle.emptyTitle')}
            </Typography>
            <Typography level='body-sm' textColor='text.secondary'>
              {t('home.circle.emptyBody')}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                component={Link}
                to='/settings/circle'
                variant='soft'
                size='sm'
                startDecorator={<GroupAdd />}
              >
                {t('home.circle.emptyAction')}
              </Button>
              {hasAnyTask && (
                <Button
                  variant='plain'
                  color='neutral'
                  size='sm'
                  onClick={dismissInvite}
                >
                  {t('home.circle.dismiss')}
                </Button>
              )}
            </Box>
          </Sheet>
        </>
      )
    }
    return null
  }

  const visibleSections = sections
    .filter(item => item.enabled && !item.removed)
    .flatMap(item => {
      const section = renderSection(item)
      return section
        ? [
            <Box
              key={item.id}
              sx={item.id === 'greeting' ? { mt: 0.5, mb: 1.5 } : undefined}
            >
              {section}
            </Box>,
          ]
        : []
    })
  if (!hasAnyTask) {
    const promptPosition = visibleSections[0]?.key === 'greeting' ? 1 : 0
    visibleSections.splice(
      promptPosition,
      0,
      <EmptyState
        key='first-task'
        icon={<AddTask />}
        title={t('home.firstTask.title')}
        description={t('home.firstTask.description')}
        primaryAction={{
          label: t('home.firstTask.action'),
          onClick: () => openCapture(null),
        }}
        secondaryAction={{
          label: t('chores:empty.browseTemplates'),
          to: `/templates?from=${TEMPLATE_ENTRY_POINT.HOME_EMPTY_STATE}`,
        }}
      />,
    )
  }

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
      {/* The desktop actions slot. On mobile the nav bar owns it, so this
          renders nothing there and the menu portals into the header instead. */}
      <PageHeader title={t('navigation.home')} />

      {editingLayout ? (
        <InlineLayoutEditor
          title={t('home.customize.action')}
          items={sections}
          getName={item =>
            t(`settings:homeSections.sections.${item.id}.name`, item.name)
          }
          renderPreview={renderSection}
          onDone={() => setEditingLayout(false)}
          onReset={resetHomeSectionsConfig}
          onSave={saveLayout}
        />
      ) : (
        <>
          <HomeActions
            taskScope={taskScope}
            onCustomizeLayout={() => setEditingLayout(true)}
          />
          <AwayLine />
          {visibleSections}
          <CaptureBar onCapture={openCapture} />
        </>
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

      {/* The action menu's reschedule / reassign / complete-with-note flows all
          open these, so Home has to mount them for the menu to be usable. */}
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

export default HomeView
