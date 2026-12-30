import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { MarkChoreComplete } from '../utils/Fetcher'

// Send the revision the person saw, even if a fresher copy has since
// arrived in the cache. Servers without revisions keep the old request.
export const useCompleteVisibleTask = () => {
  const client = useQueryClient()
  const { t } = useTranslation('chores')
  return useCallback(
    async (task, body, completedDate = null) => {
      const { id, syncVersion } = task
      const payload =
        syncVersion > 0 ? { ...body, actionOptions: { syncVersion } } : body
      try {
        return await MarkChoreComplete(id, payload, completedDate, null)
      } catch (error) {
        if (error.status !== 409) throw error
        client.invalidateQueries({ queryKey: ['chores'] })
        client.invalidateQueries({ queryKey: ['chore', String(id)] })
        client.invalidateQueries({ queryKey: ['choreHistory', String(id)] })
        throw new Error(t('actions.taskChanged'))
      }
    },
    [client, t],
  )
}
