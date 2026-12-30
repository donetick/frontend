import { Capacitor } from '@capacitor/core'
import {
  Archive,
  Checklist,
  DeleteSweep,
  EventAvailable,
  HourglassEmpty,
  PauseCircleOutline,
} from '@mui/icons-material'
import { Box, Button, Container, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'

import EmptyState from '../../components/common/EmptyState'
import {
  PageActionsButton,
  PageActionsSlot,
} from '../../components/PageActions'
import PageHeader from '../../components/PageHeader'
import { viewportMedia } from '../../constants/responsive'
import { useImpersonateUser } from '../../contexts/ImpersonateUserContext.jsx'
import { useLocalization } from '../../contexts/LocalizationContext'
import { usePaywall } from '../../contexts/PaywallContext'
import { useChorePermissions } from '../../hooks/useChorePermissions'
import { useCompleteVisibleTask } from '../../hooks/useCompleteVisibleTask'
import { usePendingCommands } from '../../hooks/usePendingCommands'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import {
  useAdaptivePattern,
  useChore,
  useChoreHistory,
} from '../../queries/ChoreQueries.jsx'
import { patchTaskDetail } from '../../queries/TaskDetailCache'
import {
  useChoreTimer,
  useDeleteTimeSession,
  usePauseChore,
  useStartChore,
} from '../../queries/TimeQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries.jsx'
import { useNotification } from '../../service/NotificationProvider'
import { absoluteAppUrl } from '../../utils/BasePath'
import { formatDueDate } from '../../utils/ChoreCardHelpers'
import {
  ChoreHistoryStatus,
  ChoreStatus,
  notInCompletionWindow,
} from '../../utils/Chores.jsx'
import {
  choreTimerFields,
  summarizeChoreHistory,
} from '../../utils/ChoreSummary'
import { commandQueue, CommandType } from '../../utils/CommandQueue'
import { partitionHistoryByPlan } from '../../utils/entitlements'
import {
  getFirstLink,
  splitTextAtFirstLink,
} from '../../utils/ExternalLinks.js'
import {
  ApproveChore,
  ArchiveChore,
  DeleteChore,
  NudgeChore,
  RejectChore,
  SkipChore,
  UnArchiveChore,
  UndoChoreAction,
  UpdateChoreAssignee,
} from '../../utils/Fetcher'
import { offlineDB } from '../../utils/OfflineDB'
import { withDefaultReminders } from '../../utils/ReminderDefaults'
import { hasEnded, keepRepeatingFields } from '../../utils/RepeatBounds'
import { getSafeBottom } from '../../utils/SafeAreaUtils.js'
import {
  getLastCompletion,
  getRecentActivity,
  getTaskKind,
  TASK_KIND,
} from '../../utils/TaskDetail'
import { rescheduleFields } from '../../utils/TaskDraft'
import { useOnHoldText } from '../Away/useAwayText'
import ChoreActionMenu from '../components/ChoreActionMenu'
import LoadingComponent from '../components/Loading.jsx'
import PendingBadge from '../components/PendingBadge'
import AssigneeModal from '../Modals/Inputs/AssigneeModal'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import NudgeModal from '../Modals/Inputs/NudgeModal'
import WriteNFCModal from '../Modals/Inputs/WriteNFCModal'
import { useProjects } from '../Projects/ProjectQueries'
import { ACTION_BAR_CLEARANCE } from './detail/ActionBar'
import CompleteWithDetailsModal from './detail/CompleteWithDetailsModal'
import EditableDescription from './detail/EditableDescription'
import EditableTitle from './detail/EditableTitle'
import Section from './detail/Section'
import StatusBanner from './detail/StatusBanner'
import TaskActionBar from './detail/TaskActionBar'
import TaskActivity from './detail/TaskActivity'
import TaskAddOptions from './detail/TaskAddOptions'
import TaskChips from './detail/TaskChips'
import TaskFacts from './detail/TaskFacts'
import TaskFiles from './detail/TaskFiles'
import TaskSheets, { projectFields, SHEET } from './detail/TaskSheets'
import TaskSubTasks from './detail/TaskSubTasks'
import { useTaskFiles } from './detail/useTaskFiles'
import { useTaskSave } from './detail/useTaskSave'
import TimePassedCard from './TimePassedCard.jsx'

const isNetworkError = err =>
  err instanceof TypeError && err.message === 'Failed to fetch'

const getNFCUrl = choreId =>
  Capacitor.getPlatform() === 'android' || Capacitor.getPlatform() === 'ios'
    ? `donetick://chores/${choreId}`
    : absoluteAppUrl(`/chores/${choreId}`)

const ChoreView = () => {
  const { choreId } = useParams()
  const { t } = useTranslation(['chores', 'common', 'history'])
  const { fmt, timeFormat } = useLocalization()
  const { isPlanKnown, isPlus } = usePaywall()
  const [choreRecord, setChore] = useState({})
  const { data: choreHistoryData } = useChoreHistory(choreId)
  const chore = useMemo(() => {
    const summary = summarizeChoreHistory(choreHistoryData?.res || [])
    return {
      ...choreRecord,
      ...summary,
      // Null until known: how many times are left is worked out from it.
      completedCount: choreHistoryData ? summary.totalCompletedCount : null,
    }
  }, [choreRecord, choreHistoryData])
  const completeVisibleTask = useCompleteVisibleTask()
  const permissions = useChorePermissions(chore)
  const onHoldText = useOnHoldText(chore)
  const navigate = useNavigate()
  const [performers, setPerformers] = useState([])
  const queryClient = useQueryClient()
  const { showError, showSuccess, showUndo } = useNotification()

  const [searchParams] = useSearchParams()

  const [isCompleting, setIsCompleting] = useState(false)
  const [confirmModelConfig, setConfirmModelConfig] = useState({
    isOpen: false,
  })
  const [activeModal, setActiveModal] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const isMobile = useResponsiveQuery('mobile')
  const [timerActionConfig, setTimerActionConfig] = useState({ isOpen: false })
  const { data: circleMembersData, isLoading: isCircleMembersLoading } =
    useCircleMembers()
  const { data: userProfile } = useUserProfile()
  const { impersonatedUser } = useImpersonateUser()
  const { after: titleAfterLink, before: titleBeforeLink } =
    splitTextAtFirstLink(chore.name)
  const displayName = `${titleBeforeLink}${titleAfterLink}`.trim()
  const externalLinks = [
    ...new Map(
      [getFirstLink(chore.name), getFirstLink(chore.description)]
        .filter(Boolean)
        .map(item => [item.href, item]),
    ).values(),
  ]

  const {
    data: choreData,
    isError: isChoreError,
    isLoading: isChoreLoading,
    isPlaceholderData,
    refetch: refetchChore,
  } = useChore(choreId)
  const { data: projects = [] } = useProjects()
  const { dismissUndo, isSaving, save } = useTaskSave({
    refetch: refetchChore,
    setTask: setChore,
    task: choreRecord,
  })
  const files = useTaskFiles({
    choreId,
    onAdded: file => {
      setChore(prev => ({
        ...prev,
        attachments: [...(prev.attachments || []), file],
      }))
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
    },
    onRemoved: file => {
      setChore(prev => ({
        ...prev,
        attachments: prev.attachments.filter(
          item => item.file_path !== file.file_path,
        ),
      }))
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
    },
  })

  const { data: pendingCmds } = usePendingCommands(choreId)
  const adaptivePattern = useAdaptivePattern(
    choreRecord,
    String(choreRecord.id) === choreId &&
      !isPlaceholderData &&
      !isChoreError &&
      !pendingCmds?.length &&
      !choreRecord._pendingUpdate &&
      choreData?.res?.frequencyType === 'adaptive' &&
      choreData.res.nextDueDate === choreRecord.nextDueDate,
  )

  const startChore = useStartChore()
  const pauseChore = usePauseChore()
  const deleteTimeSession = useDeleteTimeSession()
  const { data: choreTimer } = useChoreTimer(choreId)

  useEffect(() => {
    if (!choreData || !choreData.res || !circleMembersData) {
      return
    }
    // What is on screen is newer until the running save has landed.
    if (!isSaving()) setChore(choreData.res)
    document.title = 'Donetick: ' + choreData.res.name

    setPerformers(circleMembersData.res)
    if (searchParams.get('auto_complete') === 'true') {
      navigate({ search: '' }, { replace: true })
      handleTaskCompletion()
    }
  }, [choreData, circleMembersData])

  const refreshTask = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['chores'] }),
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] }),
      queryClient.invalidateQueries({ queryKey: ['choreHistory', choreId] }),
      queryClient.invalidateQueries({ queryKey: ['choreTimer', choreId] }),
    ])

  const handleTaskCompletion = async ({
    completedDate = null,
    note = null,
  } = {}) => {
    setIsCompleting(true)
    try {
      const resp = await completeVisibleTask(
        choreRecord.id ? choreRecord : choreData.res,
        impersonatedUser
          ? { completedBy: impersonatedUser.userId, note }
          : { note },
        completedDate,
      )
      if (resp.ok) {
        const data = await resp.json()
        setChore(data.res)
        await refreshTask()
        showSuccess({
          title: hasEnded(data.res)
            ? t('taskPage.bounds.endedToast')
            : t('choreView.taskCompleted'),
          undoAction: async () => {
            try {
              const undoResponse = await UndoChoreAction(choreId)
              if (undoResponse.ok) {
                await refreshTask()
                showUndo({
                  title: t('choreView.undoSuccessful'),
                })
              } else {
                throw new Error(t('choreView.unableUndo'))
              }
            } catch (error) {
              showError({
                title: t('choreView.undoFailed'),
                message: t('choreView.undoFailedMessage'),
              })
            }
          },
        })
      } else {
        throw new Error(t('permissions.failed'))
      }
    } catch (error) {
      if (isNetworkError(error)) {
        const cmdId = await commandQueue.enqueue(
          CommandType.COMPLETE_CHORE,
          choreId,
          {
            id: choreId,
            body: impersonatedUser
              ? { completedBy: impersonatedUser.userId, note }
              : { note },
            completedDate: completedDate || null,
            performer: null,
          },
        )
        await offlineDB.savePendingHistory({
          id: -Date.now(),
          choreId: Number(choreId),
          completedBy: impersonatedUser?.userId || userProfile?.id || 0,
          performedAt: completedDate || new Date().toISOString(),
          dueDate: chore.nextDueDate || null,
          notes: note || null,
          status: 1,
          points: chore.points || 0,
          pending: true,
        })
        queryClient.invalidateQueries({ queryKey: ['choreHistory', choreId] })
        queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
        showSuccess({
          message: t('choreView.offlineComplete'),
          undoAction: async () => {
            await commandQueue.cancel(cmdId)
            queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
          },
        })
      } else {
        showError({
          title: t('choreView.unableComplete'),
          message: error?.message,
        })
      }
    } finally {
      setIsCompleting(false)
    }
  }
  const handleSkippingTask = async () => {
    try {
      const response = await SkipChore(choreId)
      if (response.ok) {
        const data = await response.json()
        setChore(data.res)
        await refreshTask()
        showSuccess({
          message: t('choreView.taskSkipped'),
          undoAction: async () => {
            try {
              const undoResponse = await UndoChoreAction(choreId)
              if (undoResponse.ok) {
                await refreshTask()
                showUndo({
                  title: t('choreView.undoSuccessful'),
                })
              } else {
                throw new Error(t('choreView.unableUndo'))
              }
            } catch (error) {
              showError({
                title: t('choreView.undoFailed'),
                message: t('choreView.undoFailedMessage'),
              })
            }
          },
        })
      }
    } catch (error) {
      if (isNetworkError(error)) {
        const cmdId = await commandQueue.enqueue(
          CommandType.SKIP_CHORE,
          choreId,
          { id: choreId },
        )
        queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
        showSuccess({
          message: t('choreView.offlineSkip'),
          undoAction: async () => {
            await commandQueue.cancel(cmdId)
            queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
          },
        })
      } else {
        showError({
          title: t('choreView.unableSkip'),
          message: error?.message,
        })
      }
    }
  }
  const handleChoreStart = () => {
    startChore.mutate(choreId, {
      onSuccess: data => {
        const newChore = {
          ...chore,
          ...data.res,
        }
        setChore(newChore)
      },
      onError: async error => {
        if (isNetworkError(error)) {
          const cmdId = await commandQueue.enqueue(
            CommandType.START_CHORE,
            choreId,
            { id: choreId },
          )
          queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
          showSuccess({
            message: t('choreView.offlineStart'),
            undoAction: async () => {
              await commandQueue.cancel(cmdId)
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
            },
          })
          return
        }

        showError({
          title: t('choreView.unableStart'),
          message: error?.message,
        })
      },
    })
  }

  const handleChorePause = () => {
    pauseChore.mutate(choreId, {
      onSuccess: data => {
        const newChore = {
          ...chore,
          ...data.res,
        }
        setChore(newChore)
      },
      onError: async error => {
        if (isNetworkError(error)) {
          const cmdId = await commandQueue.enqueue(
            CommandType.PAUSE_CHORE,
            choreId,
            { id: choreId },
          )
          queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
          showSuccess({
            message: t('choreView.offlinePause'),
            undoAction: async () => {
              await commandQueue.cancel(cmdId)
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
            },
          })
          return
        }

        showError({
          title: t('choreView.unablePause'),
          message: error?.message,
        })
      },
    })
  }

  const handleClearAllTime = () => {
    setTimerActionConfig({
      isOpen: true,
      title: t('choreView.clearAllTimeRecords'),
      message: t('choreView.clearAllTimeConfirmation'),
      confirmText: t('choreView.clearAllTimeRecords'),
      cancelText: t('common:cancel'),
      onClose: async confirmed => {
        if (confirmed) {
          if (choreTimer?.res?.id) {
            deleteTimeSession.mutate(
              { choreId, sessionId: choreTimer.res.id },
              {
                onError: error => showError({ message: error.message }),
                onSuccess: data => {
                  const newChore = {
                    ...chore,
                    ...data.res,
                  }
                  setChore(newChore)
                },
              },
            )
          }
        }
        setTimerActionConfig({})
      },
    })
  }

  const reviewChore = async action => {
    try {
      const response = await action(choreId)
      const data = await response.json()
      setChore(data.res)
      await refreshTask()
    } catch (error) {
      showError({ message: error.message })
    }
  }
  const handleApproveChore = () => reviewChore(ApproveChore)
  const handleRejectChore = () => reviewChore(RejectChore)

  // Restored as it is, it would have no date and end again right away.
  const handleKeepRepeating = async () => {
    const last = getLastCompletion(choreHistoryData?.res)
    const saved = await save(task => keepRepeatingFields(task, last), {
      undo: true,
    })
    if (saved) queryClient.invalidateQueries({ queryKey: ['archivedChores'] })
  }

  const handleUnarchiveChore = async () => {
    if (hasEnded(choreRecord) && permissions.edit) {
      await handleKeepRepeating()
      return
    }
    try {
      const response = await UnArchiveChore(choreId)
      if (response.ok) {
        await offlineDB.saveChores([{ ...chore, isActive: true }])
        setChore({ ...chore, isActive: true })
        queryClient.invalidateQueries({ queryKey: ['chores'] })
        queryClient.invalidateQueries({ queryKey: ['archivedChores'] })
      }
    } catch (error) {
      const isNetworkError = err =>
        err instanceof TypeError && err.message === 'Failed to fetch'
      if (isNetworkError(error)) {
        const cmdId = await commandQueue.enqueue(
          CommandType.UNARCHIVE_CHORE,
          choreId,
          { id: choreId },
        )
        await offlineDB.saveChores([
          { ...chore, isActive: true, _pending: 'unarchive' },
        ])
        setChore({ ...chore, isActive: true })
        queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
        showSuccess({
          message: t('choreView.offlineRestore'),
          undoAction: async () => {
            await commandQueue.cancel(cmdId)
            await offlineDB.saveChores([{ ...chore, isActive: false }])
            setChore({ ...chore, isActive: false })
            queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
          },
        })
      } else {
        showError({
          title: t('choreView.restoreFailed'),
          message: error.message || t('choreView.unableRestore'),
        })
      }
    }
  }

  const handleArchiveChore = async () => {
    try {
      const response = await ArchiveChore(choreId)
      if (response.ok) {
        await offlineDB.saveChores([{ ...chore, isActive: false }])
        setChore({ ...chore, isActive: false })
        queryClient.invalidateQueries({ queryKey: ['chores'] })
        queryClient.invalidateQueries({ queryKey: ['archivedChores'] })
      }
    } catch (error) {
      showError({
        title: t('choreView.failedArchive'),
        message: error?.message || t('choreView.unableArchiveTask'),
      })
    }
  }

  const confirmDeleteChore = () => {
    setConfirmModelConfig({
      isOpen: true,
      title: t('choreView.deleteTaskTitle'),
      message: t('choreView.deleteTaskMessage'),
      confirmText: t('common:delete'),
      cancelText: t('choreView.cancel'),
      onClose: async confirmed => {
        setConfirmModelConfig({})
        if (!confirmed) return
        try {
          const response = await DeleteChore(choreId)
          if (!response.ok) throw new Error(t('permissions.failed'))
          if (response.ok) {
            queryClient.invalidateQueries({ queryKey: ['chores'] })
            showSuccess({
              title: t('choreView.taskDeletedTitle'),
            })
            navigate('/chores')
          }
        } catch (error) {
          showError({
            title: t('choreView.failedDelete'),
            message: error?.message || t('choreView.unableDeleteTask'),
          })
        }
      },
    })
  }

  const handleNudge = async ({ message, notifyAllAssignees }) => {
    try {
      const response = await NudgeChore(choreId, {
        message,
        notifyAllAssignees,
      })
      if (!response.ok) {
        throw new Error(t('choreView.failedSendNudgeError'))
      }
      const data = await response.json()
      showSuccess({
        title: t('choreView.nudgeSentTitle'),
        message: data.message,
      })
    } catch (error) {
      showError({
        title: t('choreView.failedSendNudgeTitle'),
        message: error?.message || t('choreView.unableSendNudge'),
      })
    }
  }

  // For people who may hand a task over but not edit it. Editors get the full
  // choice of who does it instead.
  const handleDelegate = async assigneeId => {
    try {
      const response = await UpdateChoreAssignee(chore.id, assigneeId)
      if (!response.ok) throw new Error(t('choreView.unableChangeAssignee'))
      const data = await response.json()
      patchTaskDetail(queryClient, chore.id, data.res)
      setChore(data.res)
      queryClient.invalidateQueries({ queryKey: ['chores'] })
    } catch (error) {
      showError({
        title: t('choreView.failedDelegate'),
        message: error?.message || t('choreView.unableChangeAssignee'),
      })
    }
  }

  // Actions the menu raises that ChoreView owns; the rest of its items either
  // navigate on their own or come in through the dedicated callbacks.
  const handleMenuAction = (type, _chore, extraData) => {
    switch (type) {
      case 'complete':
        handleTaskCompletion()
        break
      case 'start':
        handleChoreStart()
        break
      case 'pause':
        handleChorePause()
        break
      case 'approve':
        handleApproveChore()
        break
      case 'reject':
        handleRejectChore()
        break
      case 'skip':
        handleSkippingTask()
        break
      case 'archive':
        handleArchiveChore()
        break
      case 'unarchive':
        handleUnarchiveChore()
        break
      case 'delete':
        confirmDeleteChore()
        break
      case 'changeDueDate':
        save(
          task =>
            withDefaultReminders(
              task,
              rescheduleFields(task, extraData?.date),
              {
                isPlus: isPlus || !isPlanKnown,
              },
            ),
          { undo: true },
        )
        break
      case 'moveToProject':
        save(task => projectFields(task, extraData?.project), { undo: true })
        break
      default:
        break
    }
  }

  if (isChoreLoading || isCircleMembersLoading) {
    // while loading the chore or circle members, return a loading state
    return <LoadingComponent />
  }
  if (isChoreError) {
    return (
      <Container maxWidth='sm'>
        <EmptyState
          variant='error'
          fullHeight
          icon={<Checklist />}
          title={t('choreView.notFoundTitle')}
          description={t('choreView.notFoundDescription')}
          primaryAction={{ label: t('archived.backToTasks'), to: '/chores' }}
        />
      </Container>
    )
  }
  const titleText = displayName || chore.name || ''
  // Short titles keep the headline; long ones step down so they stay a few lines.
  const titleLevel =
    titleText.length > 90
      ? 'title-md'
      : titleText.length > 45
        ? 'title-lg'
        : 'h3'
  const isArchived = chore.isActive === false
  const canEdit = permissions.edit && !isArchived
  const currentUserId = impersonatedUser?.userId || userProfile?.id
  const kind = getTaskKind(chore)
  const hasTimer = [ChoreStatus.ACTIVE, ChoreStatus.PAUSED].includes(
    chore.status,
  )
  const availableFrom = notInCompletionWindow(chore)
    ? formatDueDate(
        moment(chore.nextDueDate).subtract(chore.completionWindow, 'hours'),
        timeFormat,
      )
    : null
  const history = choreHistoryData?.res || []
  // Same window the full history screen applies to free accounts.
  const { visible: readableHistory } = partitionHistoryByPlan(
    history,
    !isPlanKnown || isPlus,
    entry => entry.performedAt || entry.updatedAt,
  )
  const recentActivity = getRecentActivity(readableHistory)
  // Unscheduled tasks already lead with who did it last and when.
  const historyAddsNothing =
    (kind === TASK_KIND.ALWAYS || kind === TASK_KIND.TRIGGER) &&
    history.length === 1 &&
    Number(history[0].status) === ChoreHistoryStatus.COMPLETED &&
    !history[0].notes
  const submission =
    chore.status === ChoreStatus.PENDING_APPROVAL &&
    history.find(
      entry => Number(entry.status) === ChoreHistoryStatus.PENDING_APPROVAL,
    )
  const creator = performers.find(p => p.userId === chore.createdBy)
  const createdOn = moment(chore.createdAt).isValid()
    ? fmt.date(chore.createdAt)
    : null
  const openSheet = name => {
    dismissUndo()
    if (name === SHEET.WHO && !permissions.edit) {
      setActiveModal('changeAssignee')
    } else {
      setSheet(name)
    }
  }
  const showHistory = () => navigate(`/chores/${choreId}/history`)

  return (
    <Container
      maxWidth='sm'
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        // `clip`, not `hidden`: hidden would make this the scroll container
        // and unstick the action bar.
        overflowX: 'clip',
        width: '100%',
        [viewportMedia.mobile]: { pb: getSafeBottom(ACTION_BAR_CLEARANCE) },
      }}
    >
      {/* No title: the task's name headlines the page below. */}
      <PageHeader />

      <PageActionsSlot>
        <ChoreActionMenu
          chore={chore}
          hiddenActions={['view']}
          additionalActions={
            hasTimer && permissions.editTime && choreTimer?.res?.id
              ? [
                  {
                    key: 'clearTimer',
                    icon: <DeleteSweep />,
                    label: t('choreView.clearAllTimeRecords'),
                    color: 'danger',
                    onClick: handleClearAllTime,
                  },
                ]
              : []
          }
          onAction={handleMenuAction}
          onNudge={() => setActiveModal('nudge')}
          onWriteNFC={() => setActiveModal('writeNFC')}
          onCompleteWithNote={() => setActiveModal('completeWithDetails')}
          onCompleteWithPastDate={() => setActiveModal('completeWithDetails')}
          onChangeAssignee={() => openSheet(SHEET.WHO)}
          onChangeDueDate={() => openSheet(SHEET.WHEN)}
          onChangePriority={priority => save({ priority: priority.value })}
          onDelete={confirmDeleteChore}
          trigger={<PageActionsButton />}
        />
      </PageActionsSlot>

      <Box component='header' sx={{ mb: 1, mt: 1 }}>
        <Box sx={{ alignItems: 'flex-start', display: 'flex', gap: 1 }}>
          <EditableTitle
            key={chore.id}
            level={titleLevel}
            value={chore.name || ''}
            onSave={canEdit ? name => save({ name }) : undefined}
          >
            {titleText}
          </EditableTitle>
          <PendingBadge commands={pendingCmds} />
        </Box>

        <TaskChips canEdit={canEdit} task={chore} onOpen={openSheet} />
      </Box>

      {isArchived && (
        <StatusBanner
          icon={hasEnded(chore) ? <EventAvailable /> : <Archive />}
          title={t(
            hasEnded(chore)
              ? 'taskPage.bounds.ended'
              : 'choreView.archivedBanner',
          )}
        />
      )}
      {!isArchived && chore.status === ChoreStatus.PENDING_APPROVAL && (
        <StatusBanner
          color='warning'
          icon={<HourglassEmpty />}
          title={t('choreView.waitingApproval')}
        >
          {submission &&
            t('choreView.submittedBy', {
              name:
                performers.find(p => p.userId === submission.completedBy)
                  ?.displayName || t('history:charts.unassigned'),
              when: fmt.relative(
                submission.performedAt || submission.updatedAt,
              ),
            })}
        </StatusBanner>
      )}
      {!isArchived &&
        onHoldText &&
        chore.status !== ChoreStatus.PENDING_APPROVAL && (
          <StatusBanner icon={<PauseCircleOutline />} title={onHoldText}>
            {t('common:away.onHoldBody')}
          </StatusBanner>
        )}
      {!isArchived && hasTimer && (
        <TimePassedCard
          disabled={
            !permissions.complete ||
            (chore.status === ChoreStatus.PAUSED && Boolean(availableFrom))
          }
          chore={{ ...chore, ...choreTimerFields(choreTimer?.res) }}
          onPause={handleChorePause}
          onResume={handleChoreStart}
          onShowDetails={() => navigate(`/chores/${choreId}/timer`)}
        />
      )}

      <TaskFacts
        adaptivePattern={adaptivePattern}
        canDelegate={permissions.delegate && !isArchived}
        canEdit={canEdit}
        chore={chore}
        currentUserId={currentUserId}
        history={history}
        links={externalLinks}
        performers={performers}
        onOpen={openSheet}
        onShowHistory={showHistory}
      />

      <EditableDescription
        // A draft belongs to one task; never carry it over to the next.
        key={chore.id}
        choreId={chore.id}
        value={chore.description || ''}
        onEditingChange={setIsEditingDescription}
        onSave={canEdit ? description => save({ description }) : undefined}
      />

      <TaskSubTasks
        canEdit={canEdit}
        canTick={permissions.complete && !isArchived}
        choreId={choreId}
        currentUserId={currentUserId}
        performers={performers}
        subTasks={chore.subTasks || []}
        onSave={save}
        onTicked={change =>
          setChore(prev => ({ ...prev, subTasks: change(prev.subTasks || []) }))
        }
      />

      <TaskFiles
        attachments={chore.attachments}
        canEdit={canEdit}
        choreId={choreId}
        onRemove={files.remove}
      />

      {canEdit && (
        <TaskAddOptions files={files} task={chore} onOpen={openSheet} />
      )}

      {history.length > 0 && !historyAddsNothing && (
        <Section
          title={t('choreView.history')}
          aside={
            <Button
              size='sm'
              variant='plain'
              onClick={showHistory}
              aria-label={t('choreView.viewHistory')}
              sx={{ minHeight: 44, mx: -1, px: 1 }}
            >
              {t('choreView.seeAll')}
            </Button>
          }
        >
          <TaskActivity entries={recentActivity} performers={performers} />
        </Section>
      )}

      {createdOn && (
        <Typography
          level='body-xs'
          sx={{ color: 'text.secondary', mb: 2, mt: 3 }}
        >
          {creator
            ? t('choreView.createdOn', {
                date: createdOn,
                name: creator.displayName,
              })
            : t('choreView.createdOnDate', { date: createdOn })}
        </Typography>
      )}

      {/* On phones the keyboard and formatting bar need this space. */}
      {!(isMobile && isEditingDescription) && (
        <TaskActionBar
          availableFrom={availableFrom}
          // Skipping means "move to the next date", which only a repeating task
          // has. It stays in the overflow menu for the others.
          canSkip={kind === TASK_KIND.REPEATING}
          chore={chore}
          isCompleting={isCompleting}
          permissions={permissions}
          onApprove={handleApproveChore}
          onComplete={() => handleTaskCompletion()}
          onCompleteWithDetails={() => setActiveModal('completeWithDetails')}
          onPause={handleChorePause}
          onReject={handleRejectChore}
          onRestore={handleUnarchiveChore}
          onSkip={handleSkippingTask}
          onStart={handleChoreStart}
        />
      )}

      <ConfirmationModal config={confirmModelConfig} />
      <ConfirmationModal config={timerActionConfig} />
      {activeModal === 'completeWithDetails' && (
        <CompleteWithDetailsModal
          choreId={chore.id}
          onClose={() => setActiveModal(null)}
          onComplete={details => {
            setActiveModal(null)
            handleTaskCompletion(details)
          }}
        />
      )}
      <TaskSheets
        currentUserId={currentUserId}
        performers={performers}
        projects={projects}
        sheet={sheet}
        task={chore}
        onClose={() => setSheet(null)}
        onSave={save}
      />
      {activeModal === 'changeAssignee' && (
        <AssigneeModal
          isOpen={true}
          members={performers.filter(member =>
            chore.assignees?.some(a => a.userId === member.userId),
          )}
          assignedTo={chore.assignedTo}
          title={t('choreView.delegateToSomeoneElse')}
          onClose={() => setActiveModal(null)}
          onSave={handleDelegate}
        />
      )}
      {activeModal === 'nudge' && (
        <NudgeModal
          config={{
            isOpen: true,
            choreId: chore.id,
            onClose: () => setActiveModal(null),
            onConfirm: handleNudge,
          }}
        />
      )}
      {activeModal === 'writeNFC' && (
        <WriteNFCModal
          config={{
            isOpen: true,
            url: getNFCUrl(choreId),
            onClose: () => setActiveModal(null),
          }}
        />
      )}
    </Container>
  )
}

// Each task gets its own page state, so nothing half-done moves to the next.
const ChoreViewRoute = () => {
  const { choreId } = useParams()
  return <ChoreView key={choreId} />
}

export default ChoreViewRoute
