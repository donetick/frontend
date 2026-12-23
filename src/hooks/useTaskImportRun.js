import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useCreateChore } from '../queries/ChoreQueries'
import { CreateLabel, GetLabels } from '../utils/Fetcher'
import { buildImportPayload } from '../utils/taskImport/buildImportPayload'
import { createImportTasks } from '../utils/taskImport/createImportTasks'
import { resolveImportLabels } from '../utils/taskImport/parseTaskImport'

// Creates a resolved task list. Running again after a partial failure only
// submits what has not been confirmed, so callers must pass the same tasks.
export function useTaskImportRun({ labels, onBusyChange }) {
  const { t } = useTranslation('chores')
  const mutation = useCreateChore()
  const queryClient = useQueryClient()
  const [results, setResults] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(false)
  const successful = useRef(new Set())

  const readLabels = data => {
    if (Array.isArray(data?.res)) return data.res
    if (Array.isArray(data)) return data
    throw new Error(t('bulkImport.labelsUnavailable'))
  }

  const run = async ({
    context,
    createMissing = false,
    extraLabelIds = [],
    labelMap = {},
    onComplete,
    onCreated,
    onSaved,
    tasks,
  }) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    onBusyChange(true)
    setError('')
    try {
      let availableLabels = labels
      if (
        createMissing &&
        resolveImportLabels(tasks, availableLabels).missing.length
      ) {
        // Re-read to avoid creating labels again after a partially failed run.
        availableLabels = readLabels(await GetLabels())
        const { missing } = resolveImportLabels(tasks, availableLabels)
        for (const name of missing.filter(name => !labelMap[name])) {
          const response = await CreateLabel({ name, color: '#9CA3AF' })
          if (!response?.ok)
            throw new Error(t('bulkImport.labelFailed', { name }))
        }
        availableLabels = readLabels(await GetLabels())
        await queryClient.invalidateQueries({ queryKey: ['labels'] })
      }
      const { missing, resolved } = resolveImportLabels(tasks, availableLabels)
      for (const name of missing) {
        const target = labelMap[name]
        const label = availableLabels.find(({ id }) => String(id) === target)
        if (target === 'skip') resolved.set(name, null)
        else if (label) resolved.set(name, label.id)
        else throw new Error(t('bulkImport.resolveLabels'))
      }
      await createImportTasks({
        tasks,
        successful: successful.current,
        buildPayload: task =>
          buildImportPayload(task, {
            ...context,
            labelIds: [
              ...new Set([
                ...task.labels
                  .map(name => resolved.get(name))
                  .filter(id => id !== null && id !== undefined),
                ...extraLabelIds,
              ]),
            ],
          }),
        create: payload => mutation.mutateAsync(payload),
        onResult: (key, result) => {
          if (result.ok) onSaved?.()
          setResults(previous => ({ ...previous, [key]: result }))
        },
        onCreated,
      })
      if (successful.current.size === tasks.length) onComplete?.(tasks.length)
    } catch (cause) {
      setError(cause.message)
    } finally {
      running.current = false
      setBusy(false)
      onBusyChange(false)
    }
  }

  return {
    busy,
    completed: Object.values(results).filter(result => result.ok).length,
    error,
    queued: Object.values(results).some(result => result.queued),
    results,
    reset: () => {
      successful.current.clear()
      setResults({})
      setError('')
    },
    run,
    setError,
  }
}
