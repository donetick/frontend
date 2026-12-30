import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'

import { track } from '../analytics'
import { useSSEContext } from '../contexts/SSEContext'
import { networkManager } from '../hooks/NetworkManager'
import { usePendingCommandsMap } from '../hooks/usePendingCommands'
import { appendChoreToSection } from '../utils/BoardOrdering'
import { commandQueue, CommandType } from '../utils/CommandQueue'
import {
  ApproveChore,
  ArchiveChore,
  CreateChore,
  DeleteChore,
  DeleteChoreHistory,
  GetArchivedChores,
  GetChoreAttachments,
  GetChoreByID,
  GetChoreDetails,
  GetChoreHistory,
  GetChoresHistory,
  GetChoresNew,
  MarkChoreComplete,
  RejectChore,
  SaveChore,
  SkipChore,
  UnArchiveChore,
  UpdateChoreHistory,
} from '../utils/Fetcher'
import { cacheChoreImages } from '../utils/ImageCache'
import { offlineDB } from '../utils/OfflineDB'
import { isOfflineFeatureEnabled } from '../utils/OfflineFeatureToggle'
import {
  applyPendingChoreCommands,
  mergePendingCreates,
} from '../utils/PendingChores'
import { syncEngine } from '../utils/SyncEngine'

// Effectively "can this action be queued offline?" — the offline feature must
// be enabled, otherwise there is no command queue to replay it later and the
// failure should surface to the user instead.
const isNetworkError = error =>
  isOfflineFeatureEnabled() &&
  ((error instanceof TypeError && error.message === 'Failed to fetch') ||
    error?.name === 'AbortError')

// The backend returns { error: "..." } on failures. Surface that message when
// it is there, flagged so callers can tell it apart from our generic fallback.
const errorFromResponse = async (resp, fallbackMessage) => {
  if (!resp) return new Error(fallbackMessage)
  let serverMessage = null
  try {
    const body = await resp.json()
    if (typeof body?.error === 'string' && body.error.trim() !== '') {
      serverMessage = body.error
    }
  } catch {
    // body was empty or not JSON, keep the fallback
  }
  const error = new Error(serverMessage || fallbackMessage)
  error.isServerMessage = Boolean(serverMessage)
  return error
}

const buildOfflineChore = task => ({
  ...task,
  id: 'temp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
  nextDueDate: task.nextDueDate || task.dueDate || null,
  _pendingCreate: true,
})

// A foreground screen must catch up even when live updates are off or
// disconnected. TanStack pauses interval fetches while the app is hidden.
const useTaskRefresh = () => {
  const { isConnected } = useSSEContext()
  return {
    staleTime: 15000,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: isConnected ? false : 60000,
  }
}

export const useChores = (includeArchive = false, { enabled = true } = {}) => {
  const { data: pending } = usePendingCommandsMap()
  const select = useCallback(
    data => ({
      ...data,
      res: data.res.map(chore =>
        applyPendingChoreCommands(chore, pending?.[String(chore.id)]),
      ),
    }),
    [pending],
  )
  return useQuery({
    select,
    queryKey: ['chores', includeArchive],
    networkMode: 'always',
    ...useTaskRefresh(),
    enabled,
    queryFn: async () => {
      if (isOfflineFeatureEnabled()) {
        try {
          // Sync from server first (coalesced with any run already in flight,
          // so a just-created chore can't be missed by a stale cursor). This
          // await no longer delays the first paint — AuthSession restores
          // this query from the cache before mounting, which makes this run a
          // background refresh.
          if (networkManager.isOnline) {
            await syncEngine.sync()
          }
          const cursor = await offlineDB.getSyncCursor()
          if (cursor > 0) {
            const cached = await offlineDB.getChores(includeArchive)
            const merged = await mergePendingCreates(cached || [])
            return { res: merged }
          }
        } catch (err) {
          // A broken cache must not brick the app — fall through to the API
          console.error('Offline cache read failed, falling back to API', err)
        }
      }

      // Offline feature disabled — fetch from API.
      try {
        const data = await GetChoresNew(includeArchive)
        if (data?.res) {
          // Only the archived-inclusive fetch is the complete list, which
          // allows cacheChores to reconcile server-side deletions
          syncEngine.cacheChores(data.res, {
            complete: includeArchive === true,
          })
        }
        const merged = await mergePendingCreates(data?.res || [])
        return { ...data, res: merged }
      } catch {
        // API failed — fall back to whatever is in the cache
        const cached = await offlineDB.getChores(includeArchive)
        const merged = await mergePendingCreates(cached || [])
        if (merged && merged.length > 0) {
          return { res: merged }
        }
        throw new Error(
          'Unable to communicate with server and no data available',
        )
      }
    },
  })
}
export const useDeleteChores = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async choreIds => {
      if (isOfflineFeatureEnabled() && !networkManager.isOnline) {
        await offlineDB.deleteChores(choreIds)
        await Promise.all(
          choreIds.map(async id => {
            await commandQueue.enqueue(CommandType.DELETE_CHORE, id, { id })
          }),
        )

        const removeDeletedChores = oldData => {
          if (!oldData?.res) return oldData

          const deletedIds = new Set(choreIds.map(id => String(id)))
          return {
            ...oldData,
            res: oldData.res.filter(chore => !deletedIds.has(String(chore.id))),
          }
        }

        queryClient.setQueryData(['chores', false], removeDeletedChores)
        queryClient.setQueryData(['chores', true], removeDeletedChores)
        return
      }
      await Promise.all(
        choreIds.map(async id => {
          const resp = await DeleteChore(id)
          if (!resp || !resp.ok) {
            throw new Error(`Failed to delete chore with ID: ${id}`)
          }
        }),
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}
export const useCreateChore = () => {
  const queryClient = useQueryClient()

  const queueOfflineCreate = async newTask => {
    const offlineChore = buildOfflineChore(newTask)
    await commandQueue.enqueue(
      CommandType.CREATE_CHORE,
      offlineChore.id,
      newTask,
    )

    queryClient.setQueryData(['chores', false], oldData => {
      if (!oldData?.res) {
        return { res: [offlineChore] }
      }

      const alreadyExists = oldData.res.some(
        chore => String(chore.id) === String(offlineChore.id),
      )
      if (alreadyExists) return oldData

      return { ...oldData, res: [...oldData.res, offlineChore] }
    })

    return offlineChore
  }

  return useMutation({
    // The function queues the change itself when offline; the default mode
    // would hold it back until the connection returns.
    networkMode: 'always',
    mutationFn: async rawTask => {
      // `source` is analytics-only metadata (typed/voice/scan/clone) — never
      // send it to the backend as part of the chore payload.
      const { source, ...taskData } = rawTask
      const newTask = appendChoreToSection(
        taskData,
        queryClient.getQueryData(['chores', false])?.res || [],
      )
      if (isOfflineFeatureEnabled() && !networkManager.isOnline) {
        return queueOfflineCreate(newTask)
      }

      try {
        const resp = await CreateChore(newTask)
        if (!resp || !resp.ok) {
          throw await errorFromResponse(resp, 'Failed to create chore')
        }
        const createdChore = await resp.json()
        if (!createdChore) {
          throw new Error('Failed to get created chore data')
        }
        track('chore_created', {
          has_due_date: Boolean(newTask.dueDate),
          has_assignee: Boolean(newTask.assignedTo),
          has_labels: Boolean(newTask.labelsV2?.length),
          has_description: Boolean(newTask.description?.trim()),
          has_recurrence: newTask.frequencyType !== 'once',
          recurrence_type: newTask.frequencyType || 'once',
          priority: typeof newTask.priority === 'number' ? newTask.priority : 0,
          source: source || 'quick_add',
        })
        return { ...newTask, id: createdChore.res }
      } catch (error) {
        if (isNetworkError(error)) {
          return queueOfflineCreate(newTask)
        }
        throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}

export const useUpdateChore = () => {
  const queryClient = useQueryClient()

  return useMutation({
    // The function queues the change itself when offline; the default mode
    // would hold it back until the connection returns.
    networkMode: 'always',
    mutationFn: async updatedChore => {
      const queueOfflineUpdate = async () => {
        await commandQueue.enqueue(
          CommandType.UPDATE_CHORE,
          updatedChore.id,
          updatedChore,
        )
        const pendingChore = { ...updatedChore, _pendingUpdate: true }
        // Persist to offline DB so cache fallback reads the updated data
        await offlineDB.saveChores([pendingChore])
        queryClient.setQueryData(['chores', false], oldData => {
          if (!oldData) return { res: [pendingChore] }
          return {
            res: oldData.res.map(chore =>
              chore.id === updatedChore.id ? pendingChore : chore,
            ),
          }
        })
        queryClient.setQueryData(
          ['chore', String(updatedChore.id)],
          oldData => {
            if (!oldData) return { res: pendingChore }
            return { ...oldData, res: pendingChore }
          },
        )
        return pendingChore
      }

      try {
        const resp = await SaveChore(updatedChore)
        if (!resp || !resp.ok) {
          throw await errorFromResponse(resp, 'Failed to save chore')
        }
        const updatedChoreRes = await resp.json()
        if (!updatedChoreRes) {
          throw new Error('Failed to get updated chore data')
        }
        queryClient.setQueryData(['chores', false], oldData => {
          if (!oldData) return { res: [updatedChore] }
          return {
            res: oldData.res.map(chore =>
              chore.id === updatedChore.id ? updatedChore : chore,
            ),
          }
        })
        track('chore_updated', {
          has_due_date: Boolean(updatedChore.dueDate),
          has_assignee: Boolean(updatedChore.assignedTo),
          has_labels: Boolean(updatedChore.labelsV2?.length),
          has_description: Boolean(updatedChore.description?.trim()),
          has_recurrence: updatedChore.frequencyType !== 'once',
          recurrence_type: updatedChore.frequencyType || 'once',
          priority:
            typeof updatedChore.priority === 'number'
              ? updatedChore.priority
              : 0,
        })
        return updatedChoreRes?.res || updatedChore
      } catch (error) {
        if (isNetworkError(error)) {
          return queueOfflineUpdate()
        }
        throw error
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      // The detail query stays fresh for minutes, so without this the view (and
      // the editor) keeps serving the pre-save chore — subtasks added while
      // editing only appeared after a reload.  https://github.com/donetick/frontend/issues/398
      queryClient.invalidateQueries({
        queryKey: ['chore', String(variables.id)],
      })
      queryClient.invalidateQueries({
        queryKey: ['choreHistory', String(variables.id)],
      })
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}

export const useChoresHistory = (initialLimit, includeMembers) => {
  const [limit, setLimit] = useState(initialLimit) // Initially, no limit is selected

  const { data, error, isLoading } = useQuery({
    queryKey: ['choresHistory', limit],
    queryFn: async () => {
      try {
        const resp = await GetChoresHistory(limit, includeMembers)
        const entries = resp?.res || []
        // Cache for offline use — fire-and-forget so a cache failure never
        // degrades the online experience
        if (entries.length > 0) {
          offlineDB
            .saveHistory(entries)
            .catch(err => console.error('Failed to cache chores history:', err))
        }
        return entries
      } catch {
        return offlineDB.getHistoryByDays(limit)
      }
    },
    staleTime: 0,
  })

  const handleLimitChange = newLimit => {
    setLimit(newLimit)
  }

  return { data, error, isLoading, handleLimitChange }
}

// Local placeholders don't mark partial sync records as fresh or overwrite
// newer network responses. Keep each placeholder scoped to its task.
const useLocalChoreData = (choreId, history = false) => {
  const [cached, setCached] = useState(null)
  useEffect(() => {
    let cancelled = false
    if (!choreId || !isOfflineFeatureEnabled()) return
    const load = async () => {
      const res = history
        ? await offlineDB.getHistoryByChore(choreId)
        : await offlineDB.getChore(choreId)
      if (history && !res?.length && !(await offlineDB.getLastSyncTime()))
        return
      if (!cancelled && res) setCached({ choreId, history, data: { res } })
    }
    load().catch(err => console.error('Failed to read local task data:', err))
    return () => {
      cancelled = true
    }
  }, [choreId, history])
  return cached?.choreId === choreId && cached?.history === history
    ? cached.data
    : undefined
}

export const useChore = choreId => {
  const queryClient = useQueryClient()
  const localData = useLocalChoreData(choreId)
  const placeholderData = useCallback(() => {
    const fromList = queryClient
      .getQueriesData({ queryKey: ['chores'] })
      .flatMap(([, data]) => data?.res || [])
      .find(chore => String(chore.id) === String(choreId))
    return fromList ? { res: { ...localData?.res, ...fromList } } : localData
  }, [queryClient, localData, choreId])
  const { data: pending } = usePendingCommandsMap()
  const select = useCallback(
    data => ({
      ...data,
      res: applyPendingChoreCommands(data.res, pending?.[String(choreId)]),
    }),
    [pending, choreId],
  )

  return useQuery({
    select,
    queryKey: ['chore', String(choreId)],
    enabled: !!choreId,
    placeholderData,
    ...useTaskRefresh(),
    queryFn: async () => {
      if (!choreId) {
        throw new Error('Chore ID is required to fetch chore details')
      }

      let response
      try {
        response = await GetChoreByID(choreId)
      } catch {
        response = null
      }

      if (response && response.ok) {
        const data = await response.json()
        // Fire-and-forget: store this chore's images (incl. attachments,
        // which only appear in detail responses) for offline use
        if (data?.res) {
          cacheChoreImages(data.res)
        }
        return data
      }

      if (response && (response.status === 403 || response.status === 404)) {
        // Server says this chore is gone/inaccessible (e.g. its project
        // turned private) — purge the stale cache instead of serving it
        await offlineDB.deleteChores([choreId]).catch(() => {})
        throw new Error('Chore is no longer accessible')
      }

      // Network/server error — try offline cache
      const cached = await offlineDB.getChore(choreId)
      if (cached) {
        return { res: cached }
      }
      throw new Error('Chore not available offline')
    },
  })
}

// /details is a read-only explanation, not the full record used for edits.
// Fetch once the new revision lands. Sharing the 'chore' prefix would also
// refetch the old revision on every save, before we have the new due date.
export const useAdaptivePattern = (task, enabled) => {
  const { id, nextDueDate, syncVersion } = task
  const active = enabled && task.frequencyType === 'adaptive' && Number(id) > 0
  const query = useQuery({
    queryKey: [
      'adaptivePattern',
      active ? String(id) : null,
      nextDueDate,
      syncVersion,
    ],
    enabled: active,
    retry: false,
    gcTime: 0,
    staleTime: 15000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: 'always',
    queryFn: async ({ signal }) => {
      if (!networkManager.isOnline) return null
      const response = await GetChoreDetails(id, signal)
      if (!response?.ok) return null
      const { res } = await response.json()
      if (!res?.adaptivePattern) return null
      if (res.syncVersion && syncVersion && res.syncVersion !== syncVersion)
        return null
      if (
        res.nextDueDate !== nextDueDate &&
        Date.parse(res.nextDueDate) !== Date.parse(nextDueDate)
      )
        return null
      return res.adaptivePattern
    },
  })
  return active && query.isSuccess && !query.isPaused ? query.data : null
}

export const useArchiveChore = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ArchiveChore,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['archivedChores'] })
    },
  })
}

export const useUnArchiveChore = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: UnArchiveChore,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['archivedChores'] })
    },
  })
}

// Kept apart from the 'chores' key on purpose: that key is invalidated after
// every completion, and the archive only changes when a task is archived,
// restored or deleted, which invalidate 'archivedChores' themselves.
export const useArchivedChores = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: ['archivedChores'],
    enabled,
    queryFn: async () => {
      const response = await GetArchivedChores()
      if (!response?.ok) throw new Error('Failed to fetch archived tasks')
      return (await response.json()).res || []
    },
  })

export const useChoreHistory = choreId => {
  const localData = useLocalChoreData(choreId, true)
  return useQuery({
    placeholderData: localData,
    queryKey: ['choreHistory', String(choreId)],
    queryFn: async () => {
      if (!choreId) {
        throw new Error('Chore ID is required to fetch history')
      }
      let json
      try {
        const response = await GetChoreHistory(choreId)
        if (response && response.ok) {
          json = await response.json()
        } else {
          throw new Error('Failed to fetch chore history')
        }
      } catch {
        const cached = await offlineDB.getHistoryByChore(choreId)
        return { res: cached }
      }
      // Cache for offline use — fire-and-forget so a cache failure never
      // degrades the online view. Inject choreId since the single-chore
      // endpoint may omit it from each entry.
      const entries = (json?.res || []).map(e =>
        e.choreId != null ? e : { ...e, choreId: Number(choreId) },
      )
      if (entries.length > 0) {
        offlineDB
          .saveHistory(entries)
          .catch(err => console.error('Failed to cache chore history:', err))
      }
      return json
    },
    enabled: !!choreId,
    staleTime: 0, // Always consider data stale
    cacheTime: 0, // Don't cache the data
    refetchOnMount: true, // Always refetch when component mounts
    refetchOnWindowFocus: true, // Refetch when window gains focus
  })
}

export const useUpdateChoreHistory = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ choreId, historyData, historyId }) => {
      const applyOptimisticUpdate = async () => {
        queryClient.setQueryData(['choreHistory', String(choreId)], oldData => {
          if (!oldData?.res) return oldData
          return {
            ...oldData,
            res: oldData.res.map(entry =>
              entry.id === historyId
                ? { ...entry, ...historyData, _pendingUpdate: true }
                : entry,
            ),
          }
        })
        queryClient.setQueriesData({ queryKey: ['choresHistory'] }, entries =>
          entries?.map(entry =>
            entry.id === historyId && String(entry.choreId) === String(choreId)
              ? { ...entry, ...historyData, _pendingUpdate: true }
              : entry,
          ),
        )
        await offlineDB.updateHistoryEntry(choreId, historyId, {
          ...historyData,
          _pendingUpdate: true,
        })
        return { queued: true }
      }

      if (isOfflineFeatureEnabled() && !networkManager.isOnline) {
        await commandQueue.enqueue(
          CommandType.UPDATE_CHORE_HISTORY,
          `${choreId}:${historyId}`,
          { choreId, historyId, historyData },
        )
        return applyOptimisticUpdate()
      }

      try {
        const response = await UpdateChoreHistory(
          choreId,
          historyId,
          historyData,
        )
        if (!response || !response.ok) {
          throw new Error('Failed to update chore history')
        }
        return response
      } catch (error) {
        if (isNetworkError(error)) {
          await commandQueue.enqueue(
            CommandType.UPDATE_CHORE_HISTORY,
            `${choreId}:${historyId}`,
            { choreId, historyId, historyData },
          )
          return applyOptimisticUpdate()
        }
        throw error
      }
    },
    onSuccess: (data, { choreId }) => {
      if (!data?.queued) {
        queryClient.invalidateQueries({
          queryKey: ['adaptivePattern', String(choreId)],
        })
        queryClient.invalidateQueries({
          queryKey: ['choreHistory', String(choreId)],
        })
        queryClient.invalidateQueries({ queryKey: ['choresHistory'] })
      }
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}

export const useDeleteChoreHistory = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ choreId, historyId }) => {
      const applyOptimisticDelete = async () => {
        queryClient.setQueryData(['choreHistory', String(choreId)], oldData => {
          if (!oldData?.res) return oldData
          return {
            ...oldData,
            res: oldData.res.map(entry =>
              entry.id === historyId
                ? { ...entry, _pendingDelete: true }
                : entry,
            ),
          }
        })
        await offlineDB.updateHistoryEntry(choreId, historyId, {
          _pendingDelete: true,
        })
        return { queued: true }
      }

      if (isOfflineFeatureEnabled() && !networkManager.isOnline) {
        await commandQueue.enqueue(
          CommandType.DELETE_CHORE_HISTORY,
          `${choreId}:${historyId}`,
          { choreId, historyId },
        )
        return applyOptimisticDelete()
      }

      try {
        const response = await DeleteChoreHistory(choreId, historyId)
        if (!response || !response.ok) {
          throw new Error('Failed to delete chore history')
        }
        return response
      } catch (error) {
        if (isNetworkError(error)) {
          await commandQueue.enqueue(
            CommandType.DELETE_CHORE_HISTORY,
            `${choreId}:${historyId}`,
            { choreId, historyId },
          )
          return applyOptimisticDelete()
        }
        throw error
      }
    },
    onSuccess: (data, { choreId }) => {
      if (!data?.queued) {
        queryClient.invalidateQueries({
          queryKey: ['adaptivePattern', String(choreId)],
        })
        queryClient.invalidateQueries({
          queryKey: ['choreHistory', String(choreId)],
        })
      }
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}

export const useMarkChoreComplete = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ body, choreId, completedDate, performer }) => {
      if (isOfflineFeatureEnabled() && !networkManager.isOnline) {
        await commandQueue.enqueue(CommandType.COMPLETE_CHORE, choreId, {
          id: choreId,
          body,
          completedDate,
          performer,
        })
        await offlineDB.savePendingHistory({
          id: -Date.now(),
          choreId: Number(choreId),
          completedBy: body?.completedBy || 0,
          performedAt: completedDate || new Date().toISOString(),
          notes: body?.note || null,
          status: 1,
          points: 0,
          pending: true,
        })
        // Optimistically update the cache to show pending state
        queryClient.setQueryData(['chores'], oldData => {
          if (!oldData) return oldData
          return {
            res: oldData.res.map(chore =>
              chore.id === choreId ? { ...chore, _pending: 'complete' } : chore,
            ),
          }
        })
        return { res: { _pending: 'complete' } }
      }

      const queueOfflineComplete = async () => {
        await commandQueue.enqueue(CommandType.COMPLETE_CHORE, choreId, {
          id: choreId,
          body,
          completedDate,
          performer,
        })
        await offlineDB.savePendingHistory({
          id: -Date.now(),
          choreId: Number(choreId),
          completedBy: body?.completedBy || 0,
          performedAt: completedDate || new Date().toISOString(),
          notes: body?.note || null,
          status: 1,
          points: 0,
          pending: true,
        })
        queryClient.setQueryData(['chores'], oldData => {
          if (!oldData) return oldData
          return {
            res: oldData.res.map(chore =>
              chore.id === choreId ? { ...chore, _pending: 'complete' } : chore,
            ),
          }
        })
        return { res: { _pending: 'complete' } }
      }

      try {
        return await MarkChoreComplete(choreId, body, completedDate, performer)
      } catch (error) {
        if (isNetworkError(error)) {
          return queueOfflineComplete()
        }
        throw error
      }
    },
    onSuccess: (_, { choreId: rawId }) => {
      const choreId = String(rawId)
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['choreHistory', choreId] })
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
      queryClient.invalidateQueries({ queryKey: ['choreTimer', choreId] })
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}

export const useSkipChore = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async choreId => {
      if (isOfflineFeatureEnabled() && !networkManager.isOnline) {
        await commandQueue.enqueue(CommandType.SKIP_CHORE, choreId, {
          id: choreId,
        })
        // Optimistically update the cache to show pending state
        queryClient.setQueryData(['chores'], oldData => {
          if (!oldData) return oldData
          return {
            res: oldData.res.map(chore =>
              chore.id === choreId ? { ...chore, _pending: 'skip' } : chore,
            ),
          }
        })
        return { res: { _pending: 'skip' } }
      }

      try {
        return await SkipChore(choreId)
      } catch (error) {
        if (isNetworkError(error)) {
          await commandQueue.enqueue(CommandType.SKIP_CHORE, choreId, {
            id: choreId,
          })
          queryClient.setQueryData(['chores'], oldData => {
            if (!oldData) return oldData
            return {
              res: oldData.res.map(chore =>
                chore.id === choreId ? { ...chore, _pending: 'skip' } : chore,
              ),
            }
          })
          return { res: { _pending: 'skip' } }
        }
        throw error
      }
    },
    onSuccess: (_, rawId) => {
      const choreId = String(rawId)
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['choreHistory', choreId] })
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
      queryClient.invalidateQueries({ queryKey: ['choreTimer', choreId] })
      queryClient.invalidateQueries({ queryKey: ['pendingCommands'] })
    },
  })
}

export const useApproveChore = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ApproveChore,
    onSuccess: (_, rawId) => {
      const choreId = String(rawId)
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['choreHistory', choreId] })
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
      queryClient.invalidateQueries({ queryKey: ['choreTimer', choreId] })
    },
  })
}

export const useRejectChore = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: RejectChore,
    onSuccess: (_, rawId) => {
      const choreId = String(rawId)
      queryClient.invalidateQueries({ queryKey: ['chores'] })
      queryClient.invalidateQueries({ queryKey: ['choreHistory', choreId] })
      queryClient.invalidateQueries({ queryKey: ['chore', choreId] })
      queryClient.invalidateQueries({ queryKey: ['choreTimer', choreId] })
    },
  })
}

export const useChoreAttachments = (choreId, hasAttachments = true) => {
  return useQuery({
    queryKey: ['choreAttachments', choreId],
    queryFn: async () => {
      const response = await GetChoreAttachments(choreId)
      if (response && response.ok) {
        return await response.json()
      }
      throw new Error('Failed to fetch attachments')
    },
    enabled: !!choreId && hasAttachments,
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  })
}
