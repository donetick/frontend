import { networkManager } from '../hooks/NetworkManager'
import { commandQueue } from './CommandQueue'
import { offlineDB } from './OfflineDB'
import { isOfflineFeatureEnabled } from './OfflineFeatureToggle'
import { mergePendingCreates } from './PendingChores'
import { getServerHealth, probeServer, SERVER_STATUS } from './ServerHealth'
import { syncEngine } from './SyncEngine'

// Once the server has answered, one slow endpoint must not hold the result.
const REFETCH_CAP_MS = 8_000

const refreshers = new Set()

/** For the few screens that load their data outside of React Query. */
export const registerRefresher = callback => {
  refreshers.add(callback)
  return () => refreshers.delete(callback)
}

const failure = (messageKey, count) => ({ ok: false, messageKey, count })

const contactServer = async () => {
  if (!isOfflineFeatureEnabled()) {
    // Without the queue there is nothing to replay, so "is it answering?" is
    // all there is to ask before refetching.
    const { status } = await probeServer()
    return status === SERVER_STATUS.healthy
  }

  const wasOffline = !networkManager.isOnline
  const didSync = await syncEngine.sync()
  // The first pass skips queued commands while the server is marked
  // unreachable; it is what clears that mark, so flush them with a second.
  if (didSync && wasOffline && networkManager.isOnline) return syncEngine.sync()
  return didSync
}

const taskQueries = new Set([
  'chores',
  'chore',
  'choreTimer',
  'choreHistory',
  'choresHistory',
  'archivedChores',
])

// Refetching a list calls sync() again. Publish the snapshot we just pulled
// and only refetch resources that have their own endpoints.
export const refreshAfterSync = async (queryClient, tasksOnly = false) => {
  const token = localStorage.getItem('token')
  let published = false
  if (isOfflineFeatureEnabled()) {
    try {
      if ((await offlineDB.getSyncCursor()) > 0) {
        const chores = await mergePendingCreates(
          await offlineDB.getChores(true),
        )
        if (
          token !== localStorage.getItem('token') ||
          !isOfflineFeatureEnabled()
        )
          return
        for (const archived of [true, false]) {
          queryClient.setQueriesData(
            { queryKey: ['chores', archived], exact: true },
            () => ({
              res: archived
                ? chores
                : chores.filter(chore => chore.isActive !== false),
            }),
          )
        }
        published = true
      }
    } catch (error) {
      console.error('Failed to read synced tasks', error)
    }
  }
  return queryClient.invalidateQueries({
    predicate: ({ queryKey: [key] }) =>
      (!tasksOnly || taskQueries.has(key)) && !(published && key === 'chores'),
  })
}

export const refreshLiveTasks = async queryClient => {
  const token = localStorage.getItem('token')
  if (!token) return
  // A failed replay must not hold back what other endpoints have to show.
  if (isOfflineFeatureEnabled()) await syncEngine.sync()
  if (token === localStorage.getItem('token'))
    await refetchScreen(queryClient, true)
}

const refetchScreen = (queryClient, tasksOnly = false) => {
  let timer
  const cap = new Promise(resolve => {
    timer = setTimeout(resolve, REFETCH_CAP_MS)
  })
  const refetch = Promise.allSettled([
    refreshAfterSync(queryClient, tasksOnly),
    ...[...refreshers].map(async refresh => refresh()),
  ])
  return Promise.race([refetch, cap]).finally(() => clearTimeout(timer))
}

/**
 * The user asking for fresh data right now: "Sync Now" and pull to refresh.
 * Resolves once the screen has had its chance to update, and never rejects.
 * Failures carry a `common` translation key naming what went wrong.
 */
export const syncNow = async queryClient => {
  try {
    if (!networkManager.deviceOnline) return failure('sync.offline')

    if (!(await contactServer())) {
      if (!networkManager.deviceOnline) return failure('sync.offline')
      const { status } = getServerHealth()
      if (status === SERVER_STATUS.unreachable)
        return failure('sync.serverUnreachable')
      if (status === SERVER_STATUS.degraded)
        return failure('sync.serverDegraded')
      return failure('sync.lastSyncFailed')
    }

    await refetchScreen(queryClient)

    // A rejected change is still waiting for attention, so a check mark over
    // it would contradict the badge in the header.
    if (isOfflineFeatureEnabled()) {
      const failed = await commandQueue.getFailed()
      if (failed.length > 0) return failure('sync.changesFailed', failed.length)
    }
    return { ok: true }
  } catch (error) {
    console.error('Manual sync failed', error)
    return failure('sync.lastSyncFailed')
  }
}
