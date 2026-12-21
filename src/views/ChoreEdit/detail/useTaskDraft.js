import { useRef, useState } from 'react'

import { applyTaskRules } from '../../../utils/TaskDraft'

/** A task that isn't saved yet. `save` has the same shape as useTaskSave's. */
export const useTaskDraft = initial => {
  const [task, setTask] = useState(initial)
  // Read by handlers that run before the next render.
  const latest = useRef(task)

  const replace = next => {
    latest.current = next
    setTask(next)
  }
  const save = change => {
    const fields =
      typeof change === 'function' ? change(latest.current) : change
    replace(applyTaskRules({ ...latest.current, ...fields }))
    return true
  }

  return { latest, replace, save, task }
}
