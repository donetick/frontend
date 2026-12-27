import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useMarkChoreComplete } from '../../queries/ChoreQueries'
import { UndoChoreAction } from '../../utils/Fetcher'

/**
 * Ticks tasks off a list without the list moving. The server gives a completed
 * task its next date, or drops it, so one that was ticked is kept as it was,
 * also after unticking: it is only back in the list once that reloads.
 *
 * `toggle` rejects when the change could not be saved.
 */
export const useTickedTasks = tasks => {
  const queryClient = useQueryClient()
  const complete = useMarkChoreComplete()
  const [touched, setTouched] = useState({})

  const isDone = task => Boolean(touched[task.id]?.isDone)
  const setDone = (task, isTicked) =>
    setTouched(current => ({
      ...current,
      [task.id]: { isDone: isTicked, task },
    }))

  const toggle = async task => {
    const isTicked = !isDone(task)
    setDone(task, isTicked)
    try {
      const response = isTicked
        ? await complete.mutateAsync({
            body: null,
            choreId: task.id,
            completedDate: null,
            performer: null,
          })
        : await UndoChoreAction(task.id)
      // A completion queued offline has no `ok`.
      if (!response || response.ok === false) throw new Error('Not saved')
      if (!isTicked) queryClient.invalidateQueries({ queryKey: ['chores'] })
    } catch (error) {
      setDone(task, !isTicked)
      throw error
    }
  }

  return {
    isDone,
    tasks: [
      ...tasks.filter(task => !touched[task.id]),
      ...Object.values(touched).map(item => item.task),
    ],
    toggle,
  }
}
