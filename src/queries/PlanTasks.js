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
    try {
      await UpdatePlannedFor(payload)
      return true
    } catch (error) {
      if (!offline || !(error instanceof TypeError)) throw error
    }
  }
  await commandQueue.enqueue(CommandType.PLAN_CHORE, task.id, payload)
  return false
}

// Each write checks the original occurrence. A changed task shouldn't prevent
// the rest from being planned, or be retried silently against a new date.
export async function planTasks(client, changes) {
  const failed = []
  const saved = new Map()
  let queued = 0
  for (let i = 0; i < changes.length; i += 4) {
    await Promise.all(
      changes.slice(i, i + 4).map(async ({ plannedFor, task }) => {
        try {
          if (await savePlan(task, plannedFor)) {
            saved.set(task.id, { task, plannedFor })
            patchTaskDetail(client, task.id, { plannedFor })
          } else queued++
        } catch {
          failed.push(task)
        }
      }),
    )
  }
  if (saved.size) {
    client.setQueriesData({ queryKey: ['chores'] }, data => {
      if (!Array.isArray(data?.res)) return data
      return {
        ...data,
        res: data.res.map(task => {
          const change = saved.get(task.id)
          return change && change.task.nextDueDate === task.nextDueDate
            ? { ...task, plannedFor: change.plannedFor }
            : task
        }),
      }
    })
  }
  if (queued) await client.invalidateQueries({ queryKey: ['pendingCommands'] })
  if (saved.size || failed.length)
    client.invalidateQueries({ queryKey: ['chores'] })
  return { failed, queued }
}
