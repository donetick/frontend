import moment from 'moment'
import { useMemo } from 'react'

import { useMinuteTick } from '../../hooks/useMinuteTick'
import { useChoresHistory } from '../../queries/ChoreQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import {
  ChoreSorter,
  ChoreStatus,
  notInCompletionWindow,
  priorityOrder,
} from '../../utils/Chores'
import {
  applyFilter,
  getFilterCount,
  getFilterOverdueCount,
} from '../../utils/FilterEngine'
import { activeDueDate, isOverdue } from '../../utils/TaskDates'
import { homeTaskFilter, isAssignedToUser } from '../../utils/TaskScope'
import { useFilters } from '../Filters/FilterQueries'
import { isCompletedOnDay } from '../History/historyStatus'
import { useProjects } from '../Projects/ProjectQueries'

// Home shows three tasks and no more. A fourth turns the screen back into a
// list, and the full list is already one tap away at /chores.
export const NEXT_UP_LIMIT = 3

// If nothing is due today or tomorrow, show only one "what's next" task.
export const NEXT_UP_FALLBACK_LIMIT = 1

// Keep overdue visible but short: enough to unblock now, not enough to turn
// Home into a second full task list.
export const OVERDUE_PREVIEW_LIMIT = 3

// How far forward Home is willing to look on a day with nothing due. Matches
// the rolling window of the `isDueThisWeek` filter operator in FilterEngine, so
// the section's "Due this week" link lands on the same set of tasks.
const HORIZON_DAYS = 7

// The number of people and projects worth putting in a strip before it stops
// being glanceable and becomes a directory.
const STRIP_LIMIT = 6

// The id the rest of the app uses for the project that holds every task nobody
// filed anywhere. It is synthesized, not stored — see useProjectFilter.
export const DEFAULT_PROJECT_ID = 'default'

/**
 * Due date first, priority as the tiebreak. ChoreSorter (priority first) is
 * right for a triage list, but Home's queue is a small, date-ordered lookahead.
 */
const dueDateFirstSorter = (a, b) => {
  if (!activeDueDate(a) && !activeDueDate(b)) return 0
  if (!activeDueDate(a)) return 1
  if (!activeDueDate(b)) return -1

  const dueDiff = new Date(activeDueDate(a)) - new Date(activeDueDate(b))
  if (dueDiff !== 0) return dueDiff

  return priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority)
}

/**
 * Everything the Home screen renders, derived from the chores list the view
 * already holds. Taking `chores` as an argument rather than reading the query
 * directly is what lets Home share one optimistic list with useChoreActions,
 * the same arrangement MyChores uses.
 */
const useHomeSummary = (
  chores,
  { scope = 'mine', userId: scopedUserId } = {},
) => {
  const {
    data: userProfile,
    error: userProfileError,
    isLoading: profileLoading,
  } = useUserProfile()
  const { data: membersData } = useCircleMembers({
    watchAdminId: userProfile?.id,
  })
  const { data: projects = [] } = useProjects()
  const { data: filters = [] } = useFilters()
  // Share the activity screen's history query, then count only local today.
  const { data: historyData } = useChoresHistory(HORIZON_DAYS, true)

  const userId = scopedUserId || userProfile?.id
  const members = useMemo(() => membersData?.res ?? [], [membersData?.res])

  const scopedChores = useMemo(
    () =>
      scope === 'everyone'
        ? chores
        : chores.filter(chore => isAssignedToUser(chore, userId)),
    [chores, scope, userId],
  )

  useMinuteTick()
  const minute = moment().startOf('minute').valueOf()
  const day = moment(minute).startOf('day').valueOf()
  const completions = useMemo(
    () => historyData?.filter(record => isCompletedOnDay(record, day)),
    [historyData, day],
  )
  const completedToday =
    scope === 'everyone'
      ? completions?.length
      : completions?.filter(
          record => String(record.completedBy) === String(userId),
        ).length

  const summary = useMemo(() => {
    const endOfTomorrow = moment(minute).add(1, 'day').endOf('day')
    const matching = key =>
      applyFilter(chores, homeTaskFilter(key, scope), { userId })
    const overdue = matching('overdue')
    const dueToday = matching('due-today')
    const dueTomorrow = matching('coming-up')
    const needsReview = matching('pending-approval')

    const horizon = scopedChores.filter(
      chore =>
        chore.status !== ChoreStatus.PENDING_APPROVAL &&
        activeDueDate(chore) &&
        moment(activeDueDate(chore)).isAfter(endOfTomorrow) &&
        moment(activeDueDate(chore)).isBefore(
          moment().startOf('day').add(HORIZON_DAYS, 'days'),
        ),
    )

    // Unlike MyChores, Home orders by due date first: it's a short queue of
    // what's coming, not a triage list, so the soonest task should lead even
    // if a later one carries higher priority.
    overdue.sort(ChoreSorter)
    dueToday.sort(dueDateFirstSorter)
    dueTomorrow.sort(dueDateFirstSorter)
    const available = chore => !notInCompletionWindow(chore)
    const nextUp = [...dueToday, ...dueTomorrow]
      .filter(available)
      .slice(0, NEXT_UP_LIMIT)
    const nextUpFallback = horizon
      .filter(available)
      .sort(dueDateFirstSorter)
      .slice(0, NEXT_UP_FALLBACK_LIMIT)
    const overduePreview = overdue
      .filter(available)
      .slice(0, OVERDUE_PREVIEW_LIMIT)

    return {
      dueToday,
      needsReview,
      nextUp,
      nextUpFallback,
      overdue,
      overduePreview,
      unplanned: matching('unplanned'),
      upcoming: dueTomorrow,
    }
  }, [chores, scope, scopedChores, userId, minute])

  // Your circle always covers everyone, even when the header is set to My tasks.
  // Credit the performer for a completion and the current assignee for open work.
  const circle = useMemo(() => {
    if (members.length < 2) return []
    const byMember = new Map()
    for (const member of members) {
      if (String(member.userId) === String(userId)) continue
      byMember.set(String(member.userId), {
        displayName: member.displayName || member.name || member.username || '',
        image: member.image,
        userId: member.userId,
        done: 0,
        open: 0,
        late: 0,
      })
    }

    for (const record of completions ?? []) {
      const member = byMember.get(String(record.completedBy))
      if (member) member.done++
    }
    const endOfToday = moment(minute).endOf('day').valueOf()
    const now = new Date()
    for (const chore of chores) {
      const member = byMember.get(String(chore.assignedTo))
      const due = activeDueDate(chore)
      if (!member || !due || chore.status === ChoreStatus.PENDING_APPROVAL)
        continue
      if (new Date(due).getTime() <= endOfToday) {
        member.open++
        if (isOverdue(chore, now)) member.late++
      }
    }

    return [...byMember.values()]
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .slice(0, STRIP_LIMIT)
  }, [chores, completions, members, userId, minute])

  const projectPulse = useMemo(() => {
    if (!projects.length) return []

    const now = moment()
    const counts = new Map()
    scopedChores.forEach(chore => {
      // A task with no project belongs to the default project, which the rest
      // of the app synthesizes under the id 'default' rather than storing.
      const projectId = chore.projectId || DEFAULT_PROJECT_ID
      const entry = counts.get(projectId) ?? {
        late: 0,
        open: 0,
        unplanned: 0,
      }
      entry.open += 1
      // No due date at all — the project is carrying work nobody has decided
      // when to do, which is a different problem from being late.
      if (!chore.nextDueDate) {
        entry.unplanned += 1
      } else if (isOverdue(chore, now.toDate())) {
        entry.late += 1
      }
      counts.set(projectId, entry)
    })

    // Some accounts already carry a real project under that id or name; only
    // synthesize one when they don't, so it never appears twice.
    const listed = projects.some(
      project =>
        project.id === DEFAULT_PROJECT_ID || project.name === 'Default Project',
    )
    const withDefault = listed
      ? projects
      : [...projects, { icon: 'FolderOpen', id: DEFAULT_PROJECT_ID }]

    return withDefault
      .map(project => ({
        icon: project.icon,
        id: project.id,
        isPrivate: project.isPrivate,
        late: counts.get(project.id)?.late ?? 0,
        name: project.name,
        open: counts.get(project.id)?.open ?? 0,
        unplanned: counts.get(project.id)?.unplanned ?? 0,
      }))
      .sort((a, b) => b.open - a.open)
      .slice(0, STRIP_LIMIT)
  }, [projects, scopedChores])

  /**
   * The same shortcut list the Filters screen leads with: pinned filters
   * first, since pinning is the user's own signal of what matters, then
   * whatever else is turning up the most matches right now.
   */
  const filterPulse = useMemo(() => {
    if (!filters.length) return []

    const context = { userId }

    return [...filters]
      .map(filter => ({
        color: filter.color,
        count: getFilterCount(scopedChores, filter, context),
        id: filter.id,
        isPinned: filter.isPinned,
        name: filter.name,
        overdueCount: getFilterOverdueCount(scopedChores, filter, context),
      }))
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
        return b.count - a.count
      })
      .slice(0, STRIP_LIMIT)
  }, [filters, scopedChores, userId])

  return {
    ...summary,
    completedToday,
    hasAnyTask: chores.length > 0 || Boolean(historyData?.length),
    circle,
    filterPulse,
    isLoading: profileLoading,
    membersData,
    projectPulse,
    userProfile,
    userProfileError,
  }
}

export default useHomeSummary
