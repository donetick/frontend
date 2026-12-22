import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { usePaywall } from '../../../contexts/PaywallContext'
import { useUpdateChore } from '../../../queries/ChoreQueries'
import { useNotification } from '../../../service/NotificationProvider'
import { restoreSubTasks } from '../../../utils/SubTaskTree'
import {
  applyTaskRules,
  changedFields,
  toTaskRequest,
} from '../../../utils/TaskDraft'

/**
 * Saves a task one change at a time. The change shows right away, and is put
 * back if the server refuses it.
 *
 * The API only takes whole tasks, so saves run one after the other, each
 * sending the task as it stands at that moment. `isSaving` tells the page to
 * leave server data alone until the last one is in.
 */
export const useTaskSave = ({ refetch, setTask, task }) => {
  const { t } = useTranslation('chores')
  const { isPlanKnown, isPlus } = usePaywall()
  const { removeNotification, showError, showSuccess } = useNotification()
  const { mutateAsync } = useUpdateChore()
  const latest = useRef(task)
  latest.current = task
  const queue = useRef(Promise.resolve())
  const pending = useRef(0)

  // An older Undo would sit on top of the next change.
  const undoToast = useRef(null)
  const dismissUndo = () => {
    if (undoToast.current !== null) removeNotification(undoToast.current)
    undoToast.current = null
  }

  const apply = next => {
    latest.current = next
    setTask(next)
  }

  const settle = async () => {
    // Steps just added get their ids from the server.
    if (pending.current === 1) {
      const result = await refetch()
      const stored = result?.data?.res
      if (pending.current === 1 && stored) apply(stored)
    }
    pending.current -= 1
  }

  const save = async (change, { undo = false } = {}) => {
    const before = latest.current
    const fields = typeof change === 'function' ? change(before) : change
    const after = applyTaskRules({ ...before, ...fields })
    const previous = changedFields(before, after)
    if (Object.keys(previous).length === 0) return true
    apply(after)

    pending.current += 1
    const request = queue.current.then(() =>
      mutateAsync(
        toTaskRequest(latest.current, { isPlus: isPlus || !isPlanKnown }),
      ),
    )
    queue.current = request.catch(() => {})

    let saved = true
    try {
      await request
      if (undo) {
        dismissUndo()
        undoToast.current = showSuccess({
          message: t('taskPage.updated'),
          undoAction: () =>
            save(current => ({
              ...previous,
              ...(previous.subTasks && {
                subTasks: restoreSubTasks(current.subTasks, previous.subTasks),
              }),
            })),
        })
      }
    } catch (error) {
      saved = false
      apply({ ...latest.current, ...previous })
      showError({
        title: t('choreView.saveFailed'),
        message: error?.isServerMessage
          ? error.message
          : t('choreEdit.saveFailedMessage'),
      })
    }

    settle()
    return saved
  }

  const isSaving = useCallback(() => pending.current > 0, [])
  return { dismissUndo, isSaving, save }
}
