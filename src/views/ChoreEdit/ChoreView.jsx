import { Capacitor } from '@capacitor/core'
import {
  Archive,
  Checklist,
  DeleteSweep,
  Edit,
  Flag,
  FolderOpen,
  HourglassEmpty,
} from '@mui/icons-material'
import { Box, Button, Chip, Container, IconButton, Typography } from '@mui/joy'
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
import { usePendingCommands } from '../../hooks/usePendingCommands'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useChore, useChoreHistory } from '../../queries/ChoreQueries.jsx'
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
  MarkChoreComplete,
  NudgeChore,
  RejectChore,
  SaveChore,
  SkipChore,
  UnArchiveChore,
  UndoChoreAction,
  UpdateChoreAssignee,
  UpdateChorePriority,
  UpdateDueDate,
} from '../../utils/Fetcher'
import { visibleLabels } from '../../utils/Labels'
import { offlineDB } from '../../utils/OfflineDB'
import Priorities from '../../utils/Priorities'
import { getSafeBottom } from '../../utils/SafeAreaUtils.js'
import {
  countSubTasks,
  getRecentActivity,
  getTaskKind,
  TASK_KIND,
} from '../../utils/TaskDetail'
import ChoreActionMenu from '../components/ChoreActionMenu'
import DueDatePickerModal, {
  combineDueDate,
  splitDueDate,
} from '../components/DueDatePickerModal'
import LoadingComponent from '../components/Loading.jsx'
import PendingBadge from '../components/PendingBadge'
import SubTasks from '../components/SubTask.jsx'
import AssigneeModal from '../Modals/Inputs/AssigneeModal'
import ConfirmationModal from '../Modals/Inputs/ConfirmationModal'
import NoteViewerModal from '../Modals/Inputs/NoteViewerModal'
import NudgeModal from '../Modals/Inputs/NudgeModal'
import WriteNFCModal from '../Modals/Inputs/WriteNFCModal'
import CompleteWithDetailsModal from './detail/CompleteWithDetailsModal'
import EditableDescription from './detail/EditableDescription'
import EditableTitle from './detail/EditableTitle'
import Section from './detail/Section'
import StatusBanner from './detail/StatusBanner'
import TaskActionBar, { ACTION_BAR_CLEARANCE } from './detail/TaskActionBar'
import TaskActivity from './detail/TaskActivity'
import TaskAttachments from './detail/TaskAttachments'
import TaskFacts from './detail/TaskFacts'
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
  const chore = useMemo(
    () => ({
      ...choreRecord,
      ...summarizeChoreHistory(choreHistoryData?.res || []),
    }),
    [choreRecord, choreHistoryData],
  )
  const permissions = useChorePermissions(chore)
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
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const isMobile = useResponsiveQuery('mobile')
  const [noteViewerConfig, setNoteViewerConfig] = useState({ isOpen: false })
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
  } = useChore(choreId)

  const { data: pendingCmds } = usePendingCommands(choreId)

  const startChore = useStartChore()
  const pauseChore = usePauseChore()
  const deleteTimeSession = useDeleteTimeSession()
  const { data: choreTimer } = useChoreTimer(choreId)

  useEffect(() => {
    if (!choreData || !choreData.res || !circleMembersData) {
      return
    }
    setChore(choreData.res)
    document.title = 'Donetick: ' + choreData.res.name

    setPerformers(circleMembersData.res)
    if (searchParams.get('auto_complete') === 'true') {
      navigate({ search: '' }, { replace: true })
      handleTaskCompletion()
    }
  }, [choreData, circleMembersData])

  const handleUpdatePriority = priority => {
    UpdateChorePriority(choreId, priority.value)
      .then(response => {
        if (!response.ok) throw new Error(t('permissions.failed'))
        if (response.ok) {
          response.json().then(() => {
            setChore(prev => ({ ...prev, priority: priority.value }))
            queryClient.invalidateQueries({ queryKey: ['chores'] })
          })
        }
      })
      .catch(error => showError({ message: error.message }))
  }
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
      const resp = await MarkChoreComplete(
        choreId,
        impersonatedUser
          ? { completedBy: impersonatedUser.userId, note }
          : { note },
        completedDate,
        null,
      )
      if (resp.ok) {
        const data = await resp.json()
        setChore(data.res)
        await refreshTask()
        showSuccess({
          title: t('choreView.taskCompleted'),
          message: t('choreView.taskCompletedMessage'),
          undoAction: async () => {
            try {
              const undoResponse = await UndoChoreAction(choreId)
              if (undoResponse.ok) {
                await refreshTask()
                showUndo({
                  title: t('choreView.undoSuccessful'),
                  message: t('choreView.taskCompletionUndone'),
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
          message: t('choreView.skipTask'),
          undoAction: async () => {
            try {
              const undoResponse = await UndoChoreAction(choreId)
              if (undoResponse.ok) {
                await refreshTask()
                showUndo({
                  title: t('choreView.undoSuccessful'),
                  message: t('choreView.taskSkipUndone'),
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

  const handleUnarchiveChore = async () => {
    try {
      const response = await UnArchiveChore(choreId)
      if (response.ok) {
        await offlineDB.saveChores([{ ...chore, isActive: true }])
        setChore({ ...chore, isActive: true })
        queryClient.invalidateQueries({ queryKey: ['chores'] })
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

  const confirmSkipTask = () => {
    setConfirmModelConfig({
      isOpen: true,
      title: t('choreView.skipTask'),
      message: t('choreView.skipTaskConfirmation'),
      confirmText: t('choreView.skip'),
      cancelText: t('choreView.cancel'),
      onClose: confirmed => {
        if (confirmed) {
          handleSkippingTask()
        }
        setConfirmModelConfig({})
      },
    })
  }

  const handleArchiveChore = async () => {
    try {
      const response = await ArchiveChore(choreId)
      if (response.ok) {
        await offlineDB.saveChores([{ ...chore, isActive: false }])
        setChore({ ...chore, isActive: false })
        queryClient.invalidateQueries({ queryKey: ['chores'] })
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
              message: t('choreView.taskDeletedMessage'),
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

  const handleDueDateChange = async newDate => {
    try {
      const response = await UpdateDueDate(choreId, newDate)
      if (!response.ok) throw new Error(t('permissions.failed'))
      if (response.ok) {
        setChore(prev => ({ ...prev, nextDueDate: newDate }))
        queryClient.invalidateQueries({ queryKey: ['chores'] })
      }
    } catch (error) {
      showError({
        title: t('choreView.failedReschedule'),
        message: error?.message || t('choreView.unableChangeDueDate'),
      })
    }
  }

  const handleMoveToProject = async project => {
    const projectId = project?.id ?? null
    try {
      const response = await SaveChore({ ...chore, projectId })
      if (!response.ok) throw new Error(t('permissions.failed'))
      if (response.ok) {
        setChore(prev => ({ ...prev, projectId }))
        queryClient.invalidateQueries({ queryKey: ['chores'] })
        showSuccess({
          title: t('choreView.taskMovedTitle'),
          message: t('choreView.taskMovedMessage', {
            project: project?.name || t('actionMenu.defaultProject'),
          }),
        })
      }
    } catch (error) {
      showError({
        title: t('choreView.failedMoveTask'),
        message: error?.message || t('choreView.unableMoveTaskToProject'),
      })
    }
  }

  // Inline edits send the stored task (not the history-merged view of it) with
  // just the changed fields. Resolves true when saved so the editor can close.
  const handleSaveFields = async fields => {
    try {
      const response = await SaveChore({ ...choreRecord, ...fields })
      if (!response.ok) throw new Error(t('permissions.failed'))
      setChore(prev => ({ ...prev, ...fields }))
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
      return true
    } catch (error) {
      showError({
        title: t('choreView.saveFailed'),
        message: error?.message,
      })
      return false
    }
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
        message: data.message || t('choreView.nudgeSentMessage'),
      })
    } catch (error) {
      showError({
        title: t('choreView.failedSendNudgeTitle'),
        message: error?.message || t('choreView.unableSendNudge'),
      })
    }
  }

  // Picking a circle member who isn't yet in the chore's assignee pool must
  // not surface the backend's "assignee not in assignees list" rejection —
  // assigning someone should always just work, so this adds them to the pool
  // first (existing per-chore state, no dedicated endpoint for it) and only
  // then assigns.
  const handleAssigneeChange = async assigneeId => {
    try {
      const isInPool = (chore.assignees || []).some(
        a => a.userId === assigneeId,
      )
      if (!isInPool) {
        const saveResponse = await SaveChore({
          ...chore,
          assignees: [...(chore.assignees || []), { userId: assigneeId }],
        })
        if (!saveResponse.ok)
          throw new Error(t('choreView.unableChangeAssignee'))
      }
      const response = await UpdateChoreAssignee(chore.id, assigneeId)
      if (!response.ok) throw new Error(t('choreView.unableChangeAssignee'))
      const data = await response.json()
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
        confirmSkipTask()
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
        handleDueDateChange(extraData?.date?.toISOString() ?? null)
        break
      case 'moveToProject':
        handleMoveToProject(extraData?.project)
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
  const priority = Priorities.find(item => item.value === chore.priority)
  const labels = visibleLabels(chore.labelsV2)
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
  const subTasks = chore.subTasks || []
  const subTaskCount = countSubTasks(subTasks)
  const creator = performers.find(p => p.userId === chore.createdBy)
  const createdOn = moment(chore.createdAt).isValid()
    ? fmt.date(chore.createdAt)
    : null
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
        {permissions.edit && (
          <IconButton
            variant='plain'
            color='neutral'
            aria-label={t('choreView.edit')}
            title={t('choreView.edit')}
            onClick={() => navigate(`/chores/${choreId}/edit`)}
          >
            <Edit />
          </IconButton>
        )}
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
          onChangeAssignee={() => setActiveModal('changeAssignee')}
          onChangeDueDate={() => setActiveModal('changeDueDate')}
          onChangePriority={handleUpdatePriority}
          onDelete={confirmDeleteChore}
          trigger={<PageActionsButton />}
        />
      </PageActionsSlot>

      <Box component='header' sx={{ mb: 1, mt: 1 }}>
        <Box sx={{ alignItems: 'flex-start', display: 'flex', gap: 1 }}>
          <EditableTitle
            level={titleLevel}
            value={chore.name || ''}
            onSave={
              permissions.edit && !isArchived
                ? name => handleSaveFields({ name })
                : undefined
            }
          >
            {titleText}
          </EditableTitle>
          <PendingBadge commands={pendingCmds} />
        </Box>

        {(chore.project || priority || labels.length > 0) && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
            {priority && (
              <Chip
                variant='soft'
                color={priority.color || 'neutral'}
                startDecorator={<Flag />}
                sx={{ '& .MuiChip-label': { color: 'text.primary' } }}
              >
                {priority.name.trim()}
              </Chip>
            )}
            {chore.project && chore.projectId === chore.project.id && (
              <Chip
                variant='soft'
                color='neutral'
                startDecorator={<FolderOpen />}
              >
                {chore.project.name}
              </Chip>
            )}
            {labels.map(label => (
              <Chip
                key={label.id ?? label.name}
                variant='soft'
                color='neutral'
                startDecorator={
                  <Box
                    sx={{
                      bgcolor: label.color,
                      borderRadius: '50%',
                      height: 10,
                      width: 10,
                    }}
                  />
                }
              >
                {label.name}
              </Chip>
            ))}
          </Box>
        )}
      </Box>

      {isArchived && (
        <StatusBanner
          icon={<Archive />}
          title={t('choreView.archivedBanner')}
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
        chore={chore}
        currentUserId={impersonatedUser?.userId || userProfile?.id}
        history={history}
        links={externalLinks}
        performers={performers}
        onChangeAssignee={
          permissions.delegate && !isArchived
            ? () => setActiveModal('changeAssignee')
            : undefined
        }
        onChangeDueDate={
          permissions.edit && !isArchived
            ? () => setActiveModal('changeDueDate')
            : undefined
        }
        onShowHistory={showHistory}
      />

      <EditableDescription
        // A draft belongs to one task; never carry it over to the next.
        key={chore.id}
        choreId={chore.id}
        value={chore.description || ''}
        onEditingChange={setIsEditingDescription}
        onSave={
          permissions.edit && !isArchived
            ? description => handleSaveFields({ description })
            : undefined
        }
      />

      {chore.attachments?.length > 0 && (
        <Section title={t('common:attachments')}>
          <TaskAttachments attachments={chore.attachments} choreId={choreId} />
        </Section>
      )}

      {subTasks.length > 0 && (
        <Section
          title={t('choreView.subtasks')}
          aside={
            <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('choreView.subtaskProgress', subTaskCount)}
            </Typography>
          }
        >
          <SubTasks
            readOnly={!permissions.complete || isArchived}
            editMode={false}
            performers={performers}
            tasks={subTasks}
            setTasks={tasks => setChore(prev => ({ ...prev, subTasks: tasks }))}
            choreId={choreId}
          />
        </Section>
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
          <TaskActivity
            entries={recentActivity}
            performers={performers}
            onViewNote={content =>
              setNoteViewerConfig({
                isOpen: true,
                title: t('choreView.note'),
                content,
                onClose: () => setNoteViewerConfig({ isOpen: false }),
              })
            }
          />
        </Section>
      )}

      {createdOn && (
        <Typography level='body-xs' sx={{ color: 'text.secondary', mt: 3 }}>
          {[
            creator
              ? t('choreView.createdOn', {
                  date: createdOn,
                  name: creator.displayName,
                })
              : t('choreView.createdOnDate', { date: createdOn }),
            chore.notification && t('taskEditor.remindersOn'),
            chore.isPrivate && t('advancedOptions.limitedVisibility'),
          ]
            .filter(Boolean)
            .join(' · ')}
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
          onReject={handleRejectChore}
          onRestore={handleUnarchiveChore}
          onSkip={confirmSkipTask}
          onStart={handleChoreStart}
        />
      )}

      <ConfirmationModal config={confirmModelConfig} />
      <ConfirmationModal config={timerActionConfig} />
      <NoteViewerModal config={noteViewerConfig} />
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
      {activeModal === 'changeDueDate' && (
        <DueDatePickerModal
          open={true}
          title={t('choreView.changeDueDate', 'Change due date')}
          {...splitDueDate(chore.nextDueDate)}
          onClose={() => setActiveModal(null)}
          onApply={parts => {
            handleDueDateChange(combineDueDate(parts)?.toISOString() ?? null)
            setActiveModal(null)
          }}
          onRemove={() => {
            handleDueDateChange(null)
            setActiveModal(null)
          }}
        />
      )}
      {activeModal === 'changeAssignee' && (
        <AssigneeModal
          isOpen={true}
          members={performers.filter(
            member =>
              permissions.edit ||
              chore.assignees?.some(a => a.userId === member.userId),
          )}
          assignedTo={chore.assignedTo}
          title={t('choreView.delegateToSomeoneElse')}
          onClose={() => setActiveModal(null)}
          onSave={handleAssigneeChange}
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

export default ChoreView
