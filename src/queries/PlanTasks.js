import { networkManager } from '../hooks/NetworkManager'
import { commandQueue, CommandType } from '../utils/CommandQueue'
import { UpdatePlannedFor } from '../utils/Fetcher'
import { isOfflineFeatureEnabled } from '../utils/OfflineFeatureToggle'
import { patchTaskDetail } from './TaskDetailCache'

async function savePlan(task, plannedFor) {
  const payload = {
    id: task.id,
    nextDueDate: task.nextDueDate,
    plannedFor,
    updatedAt: task.updatedAt || new Date().toISOString(),
  }
  const offline = isOfflineFeatureEnabled()
  if (!offline || networkManager.isOnline) {
    let response
    try {
      response = await UpdatePlannedFor(payload)
    } catch (error) {
      if (!offline || !(error instanceof TypeError)) throw error
    }
    if (response) {
      const { res } = await response.json()
      // Keep the server's full timestamp precision for the next edit or Undo.
      return { fields: { plannedFor, updatedAt: res.updatedAt } }
    }
  }
  const commandId = await commandQueue.enqueue(
    CommandType.PLAN_CHORE,
    task.id,
    payload,
  )
  return { commandId }
}

// Keep writes in order even on older SQLite servers that cannot upgrade
// concurrent read transactions to writers. Each occurrence can fail independently.
export async function planTasks(client, changes) {
  const failed = []
  const saved = new Map()
  const undo = []
  let queued = 0
  let cancelled = false
  for (const { cancelId, plannedFor, task } of changes) {
    try {
      if (cancelId !== undefined) {
        // Only cancel our own unsynced edit. A newer plan or an in-flight
        // replay must not be overwritten with an old task revision.
        const pending = await commandQueue.getPendingForEntity(task.id)
        const last = pending.at(-1)
        if (last?.id !== cancelId || last.status !== 'pending') {
          failed.push(task)
          continue
        }
        await commandQueue.cancel(cancelId)
        cancelled = true
        continue
      }
      const { commandId, fields } = await savePlan(task, plannedFor)
      if (fields) {
        saved.set(task.id, { task, fields })
        patchTaskDetail(client, task.id, fields)
      } else queued++
      undo.push({
        task: { ...task, ...fields },
        plannedFor: task.plannedFor ?? null,
        cancelId: commandId,
      })
    } catch {
      failed.push(task)
    }
  }
  if (saved.size) {
    client.setQueriesData({ queryKey: ['chores'] }, data => {
      if (!Array.isArray(data?.res)) return data
      return {
        ...data,
        res: data.res.map(task => {
          const change = saved.get(task.id)
          return change && change.task.nextDueDate === task.nextDueDate
            ? { ...task, ...change.fields }
            : task
        }),
      }
    })
  }
  if (queued || cancelled)
    await client.invalidateQueries({ queryKey: ['pendingCommands'] })
  if (saved.size || failed.length)
    client.invalidateQueries({ queryKey: ['chores'] })
  return { failed, queued, undo }
}
