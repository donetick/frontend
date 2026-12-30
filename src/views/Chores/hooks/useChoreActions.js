import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useCompleteVisibleTask } from '../../../hooks/useCompleteVisibleTask'
import {
  useArchiveChore,
  useUnArchiveChore,
} from '../../../queries/ChoreQueries'
import { patchTaskDetail } from '../../../queries/TaskDetailCache'
import { usePauseChore, useStartChore } from '../../../queries/TimeQueries'
import { commandQueue, CommandType } from '../../../utils/CommandQueue'
import {
  ApproveChore,
  DeleteChore,
  GetChoreByID,
  NudgeChore,
  RejectChore,
  SaveChore,
  SkipChore,
  UndoChoreAction,
  UpdateChoreAssignee,
  UpdateChorePriority,
  UpdateDueDate,
} from '../../../utils/Fetcher'
import { MoveProjectChore } from '../../../utils/Fetcher'
import { isPlusAccount } from '../../../utils/Helpers'
import { offlineDB } from '../../../utils/OfflineDB'
import { isOfflineFeatureEnabled } from '../../../utils/OfflineFeatureToggle'
import { toTaskRequest } from '../../../utils/TaskDraft'

// Effectively "can this action be queued offline?" — requires the offline
// feature, otherwise there is no command queue to replay it later.
const isNetworkError = err =>
  isOfflineFeatureEnabled() &&
  err instanceof TypeError &&
  err.message === 'Failed to fetch'

// "No specific time" is stored as end of day, and it has to be exactly
// 23:59:59 — that stamp is what ChoreEdit writes and what the task card checks
// to render "Today" rather than "Today 11:59 PM". Rebuilding from HH:mm alone
// would land on :00 seconds and lose that meaning.
const END_OF_DAY = '23:59'
const atTimeOfDay = (date, time) =>
  (!time || time === END_OF_DAY
    ? moment(date, 'YYYY-MM-DD').endOf('day')
    : moment(`${date} ${time}`, 'YYYY-MM-DD HH:mm')
  ).toISOString()

// Fetcher calls resolve with a Response even on 4xx/5xx, so a bulk run has to
// check explicitly or it will report failures as successes.
const expectOk = async request => {
  const response = await request
  if (!response?.ok) throw new Error('Request failed')
  return response
}

// A list action can also change the schedule in an open task pane.
const refreshSchedule = (client, id) => {
  client.invalidateQueries({ queryKey: ['chore', String(id)] })
  client.invalidateQueries({ queryKey: ['choreHistory', String(id)] })
}

export const useChoreActions = ({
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
}) => {
  const { t } = useTranslation('chores')
  const queryClient = useQueryClient()
  const completeVisibleTask = useCompleteVisibleTask()
  const archiveChore = useArchiveChore()
  const unarchiveChore = useUnArchiveChore()
  const startChore = useStartChore()
  const pauseChore = usePauseChore()

  const updateChoreInState = useCallback(
    (updatedChore, event, { skipInvalidation = false } = {}) => {
      let newChores = chores.map(c =>
        c.id === updatedChore.id ? updatedChore : c,
      )

      if (
        event === 'archive' ||
        (event === 'completed' && updatedChore.frequencyType === 'once') ||
        updatedChore.frequencyType === 'trigger'
      ) {
        newChores = newChores.filter(c => c.id !== updatedChore.id)
      }

      setChores(newChores)

      if (!skipInvalidation) {
        queryClient.invalidateQueries({ queryKey: ['chores'] })
      }

      const undoableActions = {
        completed: t('actions.undoable.completed'),
        approved: t('actions.undoable.approved'),
        rejected: t('actions.undoable.rejected'),
        skipped: t('actions.undoable.skipped'),
      }

      // Archiving hides the task from every list, so offer the way back
      // right away rather than only from the Archived tasks page.
      if (event === 'archive') {
        showSuccess({
          title: t('actions.archivedTitle'),
          message: t('actions.archivedMessage'),
          undoAction: () =>
            unarchiveChore.mutate(updatedChore.id, {
              onError: () =>
                showError({
                  title: t('choreView.restoreFailed'),
                  message: t('archived.unexpectedError'),
                }),
            }),
        })
        return
      }

      if (undoableActions[event]) {
        refreshSchedule(queryClient, updatedChore.id)
        queryClient.invalidateQueries({ queryKey: ['choresHistory'] })
        showSuccess({
          message: undoableActions[event],
          undoAction: async () => {
            try {
              const undoResponse = await UndoChoreAction(updatedChore.id)
              if (undoResponse.ok) {
                refreshSchedule(queryClient, updatedChore.id)
                queryClient.invalidateQueries({ queryKey: ['choresHistory'] })
                queryClient.invalidateQueries({ queryKey: ['chores'] })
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
        return
      }

      const notifications = {
        rescheduled: {
          type: 'success',
          title: t('actions.rescheduledTitle'),
        },
        'due-date-removed': {
          type: 'success',
          title: t('actions.unplannedTitle'),
        },
        unarchive: {
          type: 'success',
          title: t('archived.restoredTitle'),
        },
        started: {
          type: 'success',
          title: t('actions.startedTitle'),
        },
        paused: {
          type: 'warning',
          title: t('actions.pausedTitle'),
        },
        deleted: {
          type: 'success',
          title: t('archived.deletedTitle'),
        },
      }

      const notification = notifications[event]
      if (notification) {
        const notifyFn =
          notification.type === 'warning' ? showWarning : showSuccess
        notifyFn({ title: notification.title, message: notification.message })
      }
    },
    [
      chores,
      setChores,
      queryClient,
      showSuccess,
      showError,
      showWarning,
      showUndo,
      unarchiveChore,
    ],
  )

  const handleChoreAction = useCallback(
    async (action, chore, extraData = {}) => {
      switch (action) {
        case 'complete':
          try {
            const response = await completeVisibleTask(
              chore,
              impersonatedUser
                ? { completedBy: impersonatedUser.userId }
                : null,
            )
            if (response.ok) {
              queryClient.invalidateQueries({ queryKey: ['choresHistory'] })
              // Online: hide the chore and show undo
              refreshSchedule(queryClient, chore.id)
              setChores(prev => prev.filter(c => c.id !== chore.id))
              queryClient.setQueriesData({ queryKey: ['chores'] }, oldData => {
                if (!oldData || !oldData.res) return oldData
                return {
                  ...oldData,
                  res: oldData.res.filter(c => c.id !== chore.id),
                }
              })
              showSuccess({
                message: t('actions.undoable.completed'),
                undoAction: async () => {
                  try {
                    const undoResponse = await UndoChoreAction(chore.id)
                    if (undoResponse.ok) {
                      refreshSchedule(queryClient, chore.id)
                      queryClient.invalidateQueries({
                        queryKey: ['choresHistory'],
                      })
                      queryClient.invalidateQueries({ queryKey: ['chores'] })
                      showUndo({
                        title: t('choreView.undoSuccessful'),
                      })
                    } else throw new Error(t('choreView.unableUndo'))
                  } catch {
                    showError({
                      title: t('choreView.undoFailed'),
                      message: t('choreView.undoFailedMessage'),
                    })
                  }
                },
              })
              queryClient.invalidateQueries({ queryKey: ['chores'] })
            } else {
              refetchChores()
            }
          } catch (error) {
            if (isNetworkError(error)) {
              // Offline — queue and show pending badge on the chore (don't hide it)
              const cmdId = await commandQueue.enqueue(
                CommandType.COMPLETE_CHORE,
                chore.id,
                {
                  id: chore.id,
                  body: impersonatedUser
                    ? { completedBy: impersonatedUser.userId }
                    : null,
                  completedDate: null,
                  performer: null,
                },
              )
              await offlineDB.savePendingHistory({
                id: -Date.now(),
                choreId: chore.id,
                completedBy: impersonatedUser?.userId || userProfile?.id || 0,
                performedAt: new Date().toISOString(),
                dueDate: chore.nextDueDate || null,
                notes: null,
                status: 1,
                points: chore.points || 0,
                pending: true,
              })
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
              showSuccess({
                title: t('actions.completionPending'),
                message: t('actions.offlineQueued'),
                undoAction: async () => {
                  await commandQueue.cancel(cmdId)
                  queryClient.invalidateQueries({
                    queryKey: ['pendingCommands'],
                  })
                },
              })
            } else {
              showError({
                title: t('actions.failCompleteTitle'),
                message: error?.message || "Couldn't complete task",
              })
            }
          }
          break

        case 'start': {
          try {
            const data = await startChore.mutateAsync(chore.id)
            updateChoreInState({ ...chore, ...data.res }, 'started', {
              skipInvalidation: true,
            })
          } catch (error) {
            if (isNetworkError(error)) {
              const cmdId = await commandQueue.enqueue(
                CommandType.START_CHORE,
                chore.id,
                { id: chore.id },
              )
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
              showSuccess({
                message: t('actions.offlineQueued'),
                undoAction: async () => {
                  await commandQueue.cancel(cmdId)
                  queryClient.invalidateQueries({
                    queryKey: ['pendingCommands'],
                  })
                },
              })
            } else {
              showError({
                title: t('actions.failStartTitle'),
                message: error?.message || "Couldn't start task",
              })
            }
          }
          break
        }

        case 'pause': {
          try {
            const data = await pauseChore.mutateAsync(chore.id)
            updateChoreInState({ ...chore, ...data.res }, 'paused', {
              skipInvalidation: true,
            })
          } catch (error) {
            if (isNetworkError(error)) {
              const cmdId = await commandQueue.enqueue(
                CommandType.PAUSE_CHORE,
                chore.id,
                { id: chore.id },
              )
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
              showSuccess({
                message: t('actions.offlineQueued'),
                undoAction: async () => {
                  await commandQueue.cancel(cmdId)
                  queryClient.invalidateQueries({
                    queryKey: ['pendingCommands'],
                  })
                },
              })
            } else {
              showError({
                title: t('actions.failPauseTitle'),
                message: error?.message || "Couldn't pause task",
              })
            }
          }
          break
        }

        case 'approve':
          try {
            const response = await ApproveChore(chore.id)
            if (response.ok) {
              const data = await response.json()
              updateChoreInState(data.res, 'approved')
            }
          } catch (error) {
            showError({
              title: t('actions.failApproveTitle'),
              message: error.message || "Couldn't approve task",
            })
          }
          break

        case 'reject':
          try {
            const response = await RejectChore(chore.id)
            if (response.ok) {
              const data = await response.json()
              updateChoreInState(data.res, 'rejected')
            }
          } catch (error) {
            showError({
              title: t('actions.failRejectTitle'),
              message: error.message || "Couldn't reject task",
            })
          }
          break

        case 'delete':
          setConfirmModelConfig({
            isOpen: true,
            title: t('deleteChore'),
            confirmText: t('archived.delete'),
            cancelText: t('choreView.cancel'),
            message: t('edit.deleteConfirm'),
            onClose: async isConfirmed => {
              if (isConfirmed === true) {
                try {
                  const response = await DeleteChore(chore.id)
                  if (!response.ok) throw new Error(t('permissions.failed'))
                  if (response.ok) {
                    setChores(chores.filter(c => c.id !== chore.id))
                    queryClient.invalidateQueries({ queryKey: ['chores'] })
                    showSuccess({
                      title: t('archived.deletedTitle'),
                    })
                  }
                } catch (error) {
                  if (isNetworkError(error)) {
                    const cmdId = await commandQueue.enqueue(
                      CommandType.DELETE_CHORE,
                      chore.id,
                      { id: chore.id },
                    )
                    setChores(prev => prev.filter(c => c.id !== chore.id))
                    queryClient.invalidateQueries({
                      queryKey: ['pendingCommands'],
                    })
                    showSuccess({
                      message: t('actions.offlineQueued'),
                      undoAction: async () => {
                        await commandQueue.cancel(cmdId)
                        queryClient.invalidateQueries({
                          queryKey: ['pendingCommands'],
                        })
                        setChores(prev => [...prev, chore])
                      },
                    })
                  } else {
                    showError({
                      title: t('actions.failDeleteTitle'),
                      message: error?.message || "Couldn't delete task",
                    })
                  }
                }
              }
              setConfirmModelConfig({})
            },
          })
          break

        case 'archive':
          try {
            await new Promise((resolve, reject) => {
              archiveChore.mutate(chore.id, {
                onSuccess: data => {
                  updateChoreInState(chore, 'archive')
                  resolve(data)
                },
                onError: async error => {
                  if (isNetworkError(error)) {
                    const cmdId = await commandQueue.enqueue(
                      CommandType.ARCHIVE_CHORE,
                      chore.id,
                      { id: chore.id },
                    )
                    await offlineDB.saveChores([
                      { ...chore, isActive: false, _pending: 'archive' },
                    ])
                    setChores(prev => prev.filter(c => c.id !== chore.id))
                    queryClient.invalidateQueries({
                      queryKey: ['pendingCommands'],
                    })
                    showSuccess({
                      message: t('actions.offlineQueued'),
                      undoAction: async () => {
                        await commandQueue.cancel(cmdId)
                        await offlineDB.saveChores([
                          { ...chore, isActive: true },
                        ])
                        queryClient.invalidateQueries({
                          queryKey: ['pendingCommands'],
                        })
                        setChores(prev => [...prev, chore])
                      },
                    })
                    resolve()
                  } else {
                    showError({
                      title: t('actions.failArchiveTitle'),
                      message: error.message || "Couldn't archive task",
                    })
                    reject(error)
                  }
                },
              })
            })
          } catch (error) {}
          break

        case 'unarchive':
          try {
            await new Promise((resolve, reject) => {
              unarchiveChore.mutate(chore.id, {
                onSuccess: data => {
                  updateChoreInState({ ...chore, isActive: true }, 'unarchive')
                  resolve(data)
                },
                onError: async error => {
                  if (isNetworkError(error)) {
                    const cmdId = await commandQueue.enqueue(
                      CommandType.UNARCHIVE_CHORE,
                      chore.id,
                      { id: chore.id },
                    )
                    await offlineDB.saveChores([
                      { ...chore, isActive: true, _pending: 'unarchive' },
                    ])
                    queryClient.invalidateQueries({
                      queryKey: ['pendingCommands'],
                    })
                    showSuccess({
                      message: t('actions.offlineQueued'),
                      undoAction: async () => {
                        await commandQueue.cancel(cmdId)
                        await offlineDB.saveChores([
                          { ...chore, isActive: false },
                        ])
                        queryClient.invalidateQueries({
                          queryKey: ['pendingCommands'],
                        })
                      },
                    })
                    resolve()
                  } else {
                    showError({
                      title: t('choreView.restoreFailed'),
                      message: error.message || "Couldn't restore task",
                    })
                    reject(error)
                  }
                },
              })
            })
          } catch (error) {}
          break

        case 'skip':
          try {
            const response = await SkipChore(chore.id)
            if (response.ok) {
              // Online: update in place (chore gets new due date)
              const data = await response.json()
              updateChoreInState(data.res, 'skipped')
            } else {
              refetchChores()
            }
          } catch (error) {
            if (isNetworkError(error)) {
              // Offline — queue and show pending badge on the chore
              const cmdId = await commandQueue.enqueue(
                CommandType.SKIP_CHORE,
                chore.id,
                { id: chore.id },
              )
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
              showSuccess({
                message: t('actions.offlineQueued'),
                undoAction: async () => {
                  await commandQueue.cancel(cmdId)
                  queryClient.invalidateQueries({
                    queryKey: ['pendingCommands'],
                  })
                },
              })
            } else {
              showError({
                title: t('actions.failSkipTitle'),
                message: error?.message || "Couldn't skip task",
              })
            }
          }
          break

        case 'changeDueDate':
          if (extraData && 'date' in extraData) {
            try {
              const response = await UpdateDueDate(chore.id, extraData.date)
              if (response.ok) {
                patchTaskDetail(queryClient, chore.id, {
                  plannedFor: null,
                  nextDueDate: extraData.date,
                })
                const eventType =
                  extraData.date === null ? 'due-date-removed' : 'rescheduled'
                updateChoreInState(
                  { ...chore, plannedFor: null, nextDueDate: extraData.date },
                  eventType,
                )
              } else {
                showError({
                  title:
                    extraData.date === null
                      ? t('actions.failRemoveDueDateTitle')
                      : t('actions.failRescheduleTitle'),
                  message: t('actions.failRescheduleMessage'),
                })
              }
            } catch (error) {
              if (isNetworkError(error)) {
                const oldDueDate = chore.nextDueDate
                const cmdId = await commandQueue.enqueue(
                  CommandType.RESCHEDULE_CHORE,
                  chore.id,
                  {
                    id: chore.id,
                    dueDate: extraData.date,
                  },
                )
                const eventType =
                  extraData.date === null ? 'due-date-removed' : 'rescheduled'
                updateChoreInState(
                  { ...chore, plannedFor: null, nextDueDate: extraData.date },
                  eventType,
                )
                queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
                showSuccess({
                  message: t('actions.offlineQueued'),
                  undoAction: async () => {
                    await commandQueue.cancel(cmdId)
                    queryClient.invalidateQueries({
                      queryKey: ['pendingCommands'],
                    })
                    const undoEventType =
                      oldDueDate === null ? 'due-date-removed' : 'rescheduled'
                    updateChoreInState(
                      { ...chore, nextDueDate: oldDueDate },
                      undoEventType,
                    )
                  },
                })
              } else {
                showError({
                  title:
                    extraData.date === null
                      ? 'Failed to remove due date'
                      : 'Failed to reschedule',
                  message: error.message || t('actions.failRescheduleMessage'),
                })
              }
            }
          } else {
            openModal(action, chore, extraData)
          }
          break

        case 'moveToProject': {
          const project = extraData?.project
          const projectId = project?.id === null ? null : project?.id
          const updatedChore = { ...chore, projectId }
          try {
            const response = await SaveChore(updatedChore)
            if (!response.ok) throw new Error(t('permissions.failed'))
            if (response.ok) {
              updateChoreInState(updatedChore, 'moved-to-project')
              showSuccess({
                title: t('actions.movedTitle'),
                message: t('actions.movedMessage', {
                  name: project?.name || t('multiToolbar.defaultProject'),
                }),
              })
            }
          } catch (error) {
            showError({
              title: t('actions.failMoveTitle'),
              message: error?.message || t('choreView.undoFailedMessage'),
            })
          }
          break
        }

        case 'changePriority': {
          const priority = extraData?.priority?.value ?? extraData?.priority
          if (priority === undefined || priority === null) break
          const updatedChore = { ...chore, priority }
          try {
            const response = await UpdateChorePriority(chore.id, priority)
            if (response.ok) {
              updateChoreInState(updatedChore, 'priority-changed')
              showSuccess({
                title: t('actions.priorityUpdatedTitle'),
              })
            } else {
              showError({
                title: t('actions.failPriorityTitle'),
                message: t('actions.failPriorityMessage'),
              })
            }
          } catch (error) {
            showError({
              title: t('actions.failPriorityTitle'),
              message: error?.message || t('actions.failPriorityMessage'),
            })
          }
          break
        }

        case 'completeWithNote':
        case 'completeWithPastDate':
        case 'changeAssignee':
        case 'writeNFC':
        case 'nudge':
          openModal(action, chore, extraData)
          break

        default:
          console.warn('Unknown action:', action)
      }
    },
    [
      impersonatedUser,
      chores,
      setChores,
      updateChoreInState,
      completeVisibleTask,
      showError,
      showSuccess,
      setConfirmModelConfig,
      openModal,
      archiveChore,
      unarchiveChore,
      startChore,
      pauseChore,
    ],
  )

  const handleChangeDueDate = useCallback(
    async newDate => {
      if (!modalChore) return
      closeModal()
      try {
        const response = await UpdateDueDate(modalChore.id, newDate)
        if (response.ok) {
          patchTaskDetail(queryClient, modalChore.id, {
            plannedFor: null,
            nextDueDate: newDate,
          })
          updateChoreInState(
            { ...modalChore, plannedFor: null, nextDueDate: newDate },
            'rescheduled',
          )
        } else {
          showError({
            title: t('actions.failRescheduleTitle'),
            message: t('actions.failRescheduleMessage'),
          })
        }
      } catch (error) {
        if (isNetworkError(error)) {
          const oldDueDate = modalChore.nextDueDate
          const cmdId = await commandQueue.enqueue(
            CommandType.RESCHEDULE_CHORE,
            modalChore.id,
            {
              id: modalChore.id,
              dueDate: newDate,
            },
          )
          updateChoreInState(
            { ...modalChore, plannedFor: null, nextDueDate: newDate },
            'rescheduled',
          )
          queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
          showSuccess({
            message: t('actions.offlineQueued'),
            undoAction: async () => {
              await commandQueue.cancel(cmdId)
              queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
              updateChoreInState(
                { ...modalChore, nextDueDate: oldDueDate },
                'rescheduled',
              )
            },
          })
        } else {
          showError({
            title: t('actions.failRescheduleTitle'),
            message: error.message || t('actions.failRescheduleMessage'),
          })
        }
      }
    },
    [
      modalChore,
      updateChoreInState,
      closeModal,
      showSuccess,
      showError,
      queryClient,
    ],
  )

  const handleCompleteWithPastDate = useCallback(
    async newDate => {
      if (!modalChore) return
      try {
        const response = await completeVisibleTask(
          modalChore,
          impersonatedUser ? { completedBy: impersonatedUser.userId } : null,
          new Date(newDate).toISOString(),
        )
        const data = await response.json()
        updateChoreInState(data.res, 'completed')
        closeModal()
      } catch (error) {
        showError({ message: error.message })
      }
    },
    [
      completeVisibleTask,
      modalChore,
      impersonatedUser,
      updateChoreInState,
      closeModal,
      showError,
    ],
  )

  // Expanding the eligible people needs a whole-task save. List rows omit
  // details such as steps, so read the current task before editing the roster.
  const handleAssigneeChange = useCallback(
    async assigneeId => {
      if (!modalChore) return
      closeModal()
      try {
        const isInPool = (modalChore.assignees || []).some(
          a => a.userId === assigneeId,
        )
        let assigned
        if (isInPool) {
          const response = await UpdateChoreAssignee(modalChore.id, assigneeId)
          if (!response.ok) throw new Error(t('actions.failAssignMessage'))
          assigned = (await response.json()).res
        } else {
          const response = await GetChoreByID(modalChore.id)
          const task = response.ok && (await response.json()).res
          if (!task) throw new Error(t('actions.failAssignMessage'))
          const assignees = task.assignees || []
          assigned = toTaskRequest(
            {
              ...task,
              assignedTo: assigneeId,
              assignees: assignees.some(person => person.userId === assigneeId)
                ? assignees
                : [...assignees, { userId: assigneeId }],
            },
            { isPlus: isPlusAccount(userProfile) },
          )
          const saved = await SaveChore({
            ...assigned,
            updatedAt: task.updatedAt,
          })
          if (!saved.ok) throw new Error(t('actions.failAssignMessage'))
        }
        patchTaskDetail(queryClient, modalChore.id, assigned)
        updateChoreInState(assigned, 'assigned')
      } catch (error) {
        showError({
          title: t('actions.failAssignTitle'),
          message: error?.message || t('actions.failAssignMessage'),
        })
      }
    },
    [
      modalChore,
      updateChoreInState,
      closeModal,
      showError,
      t,
      queryClient,
      userProfile,
    ],
  )

  const handleCompleteWithNote = useCallback(
    async note => {
      if (!modalChore) return
      try {
        const response = await completeVisibleTask(
          modalChore,
          impersonatedUser
            ? { note, completedBy: impersonatedUser.userId }
            : { note },
        )
        const data = await response.json()
        updateChoreInState(data.res, 'completed')
        closeModal()
      } catch (error) {
        showError({ message: error.message })
      }
    },
    [
      completeVisibleTask,
      modalChore,
      impersonatedUser,
      updateChoreInState,
      closeModal,
      showError,
    ],
  )

  const handleNudge = useCallback(
    async ({ choreId, message, notifyAllAssignees }) => {
      try {
        const response = await NudgeChore(choreId, {
          message,
          notifyAllAssignees,
        })
        if (response.ok) {
          const data = await response.json()
          showSuccess({
            title: t('actions.nudgeSentTitle'),
            message: data.message,
          })
        } else {
          throw new Error(t('actions.nudgeFailed'))
        }
      } catch (error) {
        showError({
          title: t('actions.failNudgeTitle'),
          message: error.message || t('choreView.unableSendNudge'),
        })
      } finally {
        closeModal()
      }
    },
    [showSuccess, showError, closeModal],
  )

  // ── bulk operations ────────────────────────────────────────────────────────
  //
  // Every bulk action is the same shape: optionally confirm, apply per chore,
  // tally what worked, tell the user, refetch, drop the selection. `runBulk`
  // owns that shape so each action only describes what it does to one chore.
  //
  // Failures are best-effort and partial: a chore that fails leaves the others
  // applied, and the toast says how many of each.

  const patchLocalChores = useCallback(
    (ids, patch) => {
      const idSet = new Set(ids)
      setChores(list =>
        list.map(chore =>
          idSet.has(chore.id)
            ? {
                ...chore,
                ...(typeof patch === 'function' ? patch(chore) : patch),
              }
            : chore,
        ),
      )
    },
    [setChores],
  )

  const removeLocalChores = useCallback(
    ids => {
      const idSet = new Set(ids)
      setChores(list => list.filter(chore => !idSet.has(chore.id)))
    },
    [setChores],
  )

  const runBulk = useCallback(
    async ({
      buildUndo,
      // { title, confirmText, message } — omitted when the picker the user
      // just used is itself the confirmation.
      confirm,
      // Toast title when the whole batch blew up.
      failedTitle = t('actions.bulk.failedTitle'),
      onSucceeded,
      perChore,
      // count => the whole translated sentence. Never glue it from parts: word
      // order and endings differ per language.
      successMessage,
      successTitle,
      targets,
    }) => {
      if (!targets || targets.length === 0) return

      const execute = async () => {
        const succeeded = []
        const failed = []

        for (const chore of targets) {
          try {
            await perChore(chore)
            succeeded.push(chore)
          } catch (error) {
            failed.push(chore)
          }
        }

        if (succeeded.length > 0) {
          onSucceeded?.(succeeded)
          showSuccess({
            title: successTitle,
            message: successMessage(succeeded.length),
            ...(buildUndo ? { undoAction: buildUndo(succeeded) } : {}),
          })
        }

        if (failed.length > 0) {
          showError({
            title: t('archived.someFailedTitle'),
            message: t('actions.bulk.someFailedMessage', {
              count: failed.length,
            }),
          })
        }

        refetchChores()
        clearSelection()
      }

      if (!confirm) {
        try {
          await execute()
        } catch (error) {
          showError({
            title: failedTitle,
            message: t('archived.unexpectedError'),
          })
        }
        return
      }

      setConfirmModelConfig({
        isOpen: true,
        cancelText: t('choreView.cancel'),
        ...confirm,
        onClose: async isConfirmed => {
          setConfirmModelConfig({})
          if (isConfirmed !== true) return
          try {
            await execute()
          } catch (error) {
            showError({
              title: failedTitle,
              message: t('archived.unexpectedError'),
            })
          }
        },
      })
    },
    [
      t,
      showSuccess,
      showError,
      refetchChores,
      clearSelection,
      setConfirmModelConfig,
    ],
  )

  const handleBulkComplete = useCallback(async () => {
    const targets = getSelectedChoresData(chores)
    runBulk({
      targets,
      confirm: {
        title: t('actions.bulk.completeTitle'),
        confirmText: t('list.complete'),
        message: t('actions.bulk.completeConfirm', { count: targets.length }),
      },
      perChore: chore =>
        expectOk(
          completeVisibleTask(
            chore,
            impersonatedUser ? { completedBy: impersonatedUser.userId } : null,
          ),
        ),
      successTitle: t('actions.bulk.completedTitle'),
      onSucceeded: tasks =>
        tasks.forEach(task => refreshSchedule(queryClient, task.id)),
      successMessage: count => t('actions.bulk.completedMessage', { count }),
      failedTitle: t('actions.bulk.completeFailedTitle'),
    })
  }, [
    t,
    getSelectedChoresData,
    chores,
    impersonatedUser,
    runBulk,
    completeVisibleTask,
    queryClient,
  ])

  const handleBulkSkip = useCallback(async () => {
    const targets = getSelectedChoresData(chores)
    runBulk({
      targets,
      confirm: {
        title: t('actions.bulk.skipTitle'),
        confirmText: t('multiToolbar.skip'),
        message: t('actions.bulk.skipConfirm', { count: targets.length }),
      },
      perChore: chore => expectOk(SkipChore(chore.id)),
      onSucceeded: tasks =>
        tasks.forEach(task => refreshSchedule(queryClient, task.id)),
      successTitle: t('actions.bulk.skippedTitle'),
      successMessage: count => t('actions.bulk.skippedMessage', { count }),
      failedTitle: t('actions.bulk.skipFailedTitle'),
      buildUndo: succeeded => async () => {
        try {
          for (const chore of succeeded) {
            await UndoChoreAction(chore.id)
            refreshSchedule(queryClient, chore.id)
          }
          queryClient.invalidateQueries({ queryKey: ['chores'] })
          showUndo({
            title: t('choreView.undoSuccessful'),
            message: t('actions.bulk.skipUndoneMessage', {
              count: succeeded.length,
            }),
          })
        } catch (error) {
          showError({
            title: t('choreView.undoFailed'),
            message: t('choreView.undoFailedMessage'),
          })
        }
      },
    })
  }, [
    t,
    getSelectedChoresData,
    chores,
    runBulk,
    queryClient,
    showUndo,
    showError,
  ])

  const handleBulkArchive = useCallback(async () => {
    const targets = getSelectedChoresData(chores)
    runBulk({
      targets,
      confirm: {
        title: t('actions.bulk.archiveTitle'),
        confirmText: t('actionMenu.archive'),
        message: t('actions.bulk.archiveConfirm', { count: targets.length }),
      },
      perChore: chore =>
        new Promise((resolve, reject) => {
          archiveChore.mutate(chore.id, {
            onSuccess: resolve,
            onError: reject,
          })
        }),
      successTitle: t('actions.bulk.archivedTitle'),
      successMessage: count => t('actions.bulk.archivedMessage', { count }),
      failedTitle: t('actions.bulk.archiveFailedTitle'),
      onSucceeded: succeeded => removeLocalChores(succeeded.map(c => c.id)),
    })
  }, [
    t,
    getSelectedChoresData,
    chores,
    runBulk,
    archiveChore,
    removeLocalChores,
  ])

  const handleBulkDelete = useCallback(async () => {
    const targets = getSelectedChoresData(chores)
    runBulk({
      targets,
      confirm: {
        title: t('actions.bulk.deleteTitle'),
        confirmText: t('archived.delete'),
        message: t('actions.bulk.deleteConfirm', { count: targets.length }),
      },
      perChore: chore => expectOk(DeleteChore(chore.id)),
      successTitle: t('archived.deletedBulkTitle'),
      successMessage: count => t('actions.bulk.deletedMessage', { count }),
      failedTitle: t('archived.bulkDeleteFailTitle'),
      onSucceeded: succeeded => removeLocalChores(succeeded.map(c => c.id)),
    })
  }, [t, getSelectedChoresData, chores, runBulk, removeLocalChores])

  const handleBulkMoveToProject = useCallback(
    async project => {
      const projectId = project?.id ?? null
      runBulk({
        targets: getSelectedChoresData(chores),
        perChore: chore => expectOk(SaveChore({ ...chore, projectId })),
        successTitle: t('actions.bulk.movedTitle'),
        successMessage: count =>
          t('actions.bulk.movedMessage', {
            count,
            name: project?.name || t('multiToolbar.defaultProject'),
          }),
        onSucceeded: succeeded =>
          patchLocalChores(
            succeeded.map(c => c.id),
            { projectId },
          ),
      })
    },
    [t, getSelectedChoresData, chores, runBulk, patchLocalChores],
  )

  const handleBulkMoveToSection = useCallback(
    async section => {
      runBulk({
        targets: getSelectedChoresData(chores),
        perChore: chore =>
          expectOk(
            MoveProjectChore(
              chore.projectId,
              Number(chore.id),
              section.id,
              null,
            ),
          ),
        successTitle: t('actions.bulk.movedTitle'),
        successMessage: count =>
          t('actions.bulk.movedMessage', { count, name: section.name }),
        onSucceeded: succeeded =>
          patchLocalChores(
            succeeded.map(c => c.id),
            { sectionId: section.id },
          ),
      })
    },
    [t, getSelectedChoresData, chores, runBulk, patchLocalChores],
  )

  // Takes the picker's { dueDateOnly, dueTime, useCustomTime } parts, or null to
  // unplan. Moving a batch is a date operation: each task keeps the time of day
  // it was already due at, so "next week 5am" moved to tomorrow becomes
  // "tomorrow 5am", and a task with no specific time stays at anytime. Only a
  // time the user explicitly picked overrides that, for the whole selection.
  const handleBulkDueDate = useCallback(
    async parts => {
      const clearing = !parts?.dueDateOnly

      const dueDateFor = chore => {
        if (clearing) return null
        if (parts.useCustomTime && parts.dueTime) {
          return atTimeOfDay(parts.dueDateOnly, parts.dueTime)
        }
        // A task with no due date yet has no hour to carry over, so it lands on
        // end of day like anything else without a specific time.
        const current = moment(chore.nextDueDate)
        return atTimeOfDay(
          parts.dueDateOnly,
          chore.nextDueDate && current.isValid()
            ? current.format('HH:mm')
            : null,
        )
      }

      runBulk({
        targets: getSelectedChoresData(chores),
        perChore: async chore => {
          const nextDueDate = dueDateFor(chore)
          await expectOk(UpdateDueDate(chore.id, nextDueDate))
          patchTaskDetail(queryClient, chore.id, {
            plannedFor: null,
            nextDueDate,
          })
        },
        successTitle: clearing
          ? t('actions.bulk.dueDateRemovedTitle')
          : t('actions.bulk.scheduledTitle'),
        successMessage: count =>
          clearing
            ? t('actions.bulk.dueDateRemovedMessage', { count })
            : t('actions.bulk.scheduledMessage', { count }),
        onSucceeded: succeeded =>
          patchLocalChores(
            succeeded.map(c => c.id),
            chore => ({
              plannedFor: null,
              nextDueDate: dueDateFor(chore),
            }),
          ),
      })
    },
    [t, getSelectedChoresData, chores, runBulk, patchLocalChores, queryClient],
  )

  const handleBulkAssignee = useCallback(
    async assigneeId => {
      runBulk({
        targets: getSelectedChoresData(chores),
        perChore: async chore => {
          const response = await expectOk(
            UpdateChoreAssignee(chore.id, assigneeId),
          )
          const { res } = await response.json()
          patchTaskDetail(
            queryClient,
            chore.id,
            res || { assignedTo: assigneeId },
          )
        },
        successTitle: t('actions.bulk.reassignedTitle'),
        successMessage: count => t('actions.bulk.reassignedMessage', { count }),
        onSucceeded: succeeded =>
          patchLocalChores(
            succeeded.map(c => c.id),
            { assignedTo: assigneeId },
          ),
      })
    },
    [t, getSelectedChoresData, chores, runBulk, patchLocalChores, queryClient],
  )

  const handleBulkPriority = useCallback(
    async priority => {
      runBulk({
        targets: getSelectedChoresData(chores),
        perChore: chore => expectOk(UpdateChorePriority(chore.id, priority)),
        successTitle: t('actions.bulk.priorityUpdatedTitle'),
        successMessage: count =>
          t('actions.bulk.priorityUpdatedMessage', { count }),
        onSucceeded: succeeded =>
          patchLocalChores(
            succeeded.map(c => c.id),
            { priority },
          ),
      })
    },
    [t, getSelectedChoresData, chores, runBulk, patchLocalChores],
  )

  // Add/remove rather than replace: a mixed selection has no single "current"
  // label set, and replacing would silently drop labels the user never saw.
  // There is no per-label endpoint, so this goes through a full chore save.
  const handleBulkLabels = useCallback(
    async (label, mode) => {
      if (!label) return
      const selected = getSelectedChoresData(chores)
      const nextLabelsFor = chore => {
        const current = chore.labelsV2 || []
        return mode === 'add'
          ? [...current, label]
          : current.filter(l => l.id !== label.id)
      }

      // Chores already in the desired state aren't worth a round trip, and
      // counting them would inflate the toast.
      const targets = selected.filter(chore => {
        const hasLabel = (chore.labelsV2 || []).some(l => l.id === label.id)
        return mode === 'add' ? !hasLabel : hasLabel
      })

      if (targets.length === 0) {
        showSuccess({
          title: t('actions.bulk.noChangesTitle'),
          message:
            mode === 'add'
              ? t('actions.bulk.labelOnAllMessage', { name: label.name })
              : t('actions.bulk.labelOnNoneMessage', { name: label.name }),
        })
        clearSelection()
        return
      }

      runBulk({
        targets,
        perChore: chore =>
          expectOk(SaveChore({ ...chore, labelsV2: nextLabelsFor(chore) })),
        successTitle:
          mode === 'add'
            ? t('actions.bulk.labelAddedTitle')
            : t('actions.bulk.labelRemovedTitle'),
        successMessage: count =>
          mode === 'add'
            ? t('actions.bulk.labelAddedMessage', { count, name: label.name })
            : t('actions.bulk.labelRemovedMessage', {
                count,
                name: label.name,
              }),
        onSucceeded: succeeded =>
          patchLocalChores(
            succeeded.map(c => c.id),
            chore => ({
              labelsV2: nextLabelsFor(chore),
            }),
          ),
      })
    },
    [
      t,
      getSelectedChoresData,
      chores,
      runBulk,
      patchLocalChores,
      showSuccess,
      clearSelection,
    ],
  )

  return {
    handleChoreAction,
    handleChangeDueDate,
    handleCompleteWithPastDate,
    handleAssigneeChange,
    handleCompleteWithNote,
    handleNudge,
    handleBulkComplete,
    handleBulkArchive,
    handleBulkDelete,
    handleBulkSkip,
    handleBulkMoveToProject,
    handleBulkMoveToSection,
    handleBulkDueDate,
    handleBulkAssignee,
    handleBulkPriority,
    handleBulkLabels,
  }
}
