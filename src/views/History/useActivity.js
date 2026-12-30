import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { usePendingCommandsMap } from '../../hooks/usePendingCommands'
import { useChores, useChoresHistory } from '../../queries/ChoreQueries'
import { isPlusHistoryWindow } from '../../utils/entitlements'

export const PERIODS = [7, 30, 90, 180, 365, 720]

// The URL is also the return address when navigating from earnings into history.
export function useActivityScope() {
  const [params, setParams] = useSearchParams()
  const { isPlus, showPaywall } = usePaywall()
  const requested = Number(params.get('days'))
  // Today reuses Home’s seven-day query. History narrows it at local midnight.
  const days =
    PERIODS.includes(requested) && (isPlus || !isPlusHistoryWindow(requested))
      ? requested
      : 7
  const member = Number(params.get('member')) || null
  const today = requested === 1
  const completedOnly = params.get('status') === 'completed'
  const hasPoints = params.get('hasPoints') === '1'
  function update(changes) {
    setParams(
      previous => {
        const next = new URLSearchParams(previous)
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) next.delete(key)
          else next.set(key, String(value))
        }
        return next
      },
      { replace: true },
    )
  }
  function setDays(next) {
    if (!isPlus && isPlusHistoryWindow(next)) {
      showPaywall(PAYWALL_REASON.HISTORY_WINDOW)
      return
    }
    update({ days: next })
  }
  return { days, member, hasPoints, today, completedOnly, setDays, update }
}

export function useActivity(days) {
  const { data: history, isLoading } = useChoresHistory(days, true)
  const { data: chores, isLoading: loadingTasks } = useChores(true)
  const { data: pending } = usePendingCommandsMap()
  const entries = useMemo(() => {
    const tasks = new Map(chores?.res?.map(task => [task.id, task]))
    return (history || [])
      .map(entry => {
        const task = tasks.get(entry.choreId)
        const at = entry.performedAt || entry.updatedAt || entry.createdAt
        return {
          ...entry,
          at,
          timestamp: Date.parse(at) || 0,
          choreName: task?.name || entry.choreName,
          labelsV2: task?.labelsV2 ?? entry.labelsV2,
          priority: task?.priority ?? entry.priority,
          pendingCommands: pending?.[entry.choreId]?.filter(
            cmd =>
              (cmd.commandType === 'update_chore_history' ||
                cmd.commandType === 'delete_chore_history') &&
              cmd.payload?.historyId === entry.id,
          ),
        }
      })
      .sort((a, b) => b.timestamp - a.timestamp)
  }, [history, chores, pending])
  return { entries, isLoading: isLoading || loadingTasks }
}
