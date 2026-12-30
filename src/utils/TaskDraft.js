import moment from 'moment'

import {
  buildAssignmentRotation,
  isRepeatingFrequency,
  normalizeAssignStrategy,
} from './AssignmentRotation.js'
import { filterMembersForProject } from './ProjectAccess.js'
import {
  hasAdaptiveReminder,
  hasReminders,
  remindersForPlan,
} from './Reminders.js'
import {
  boundsFields,
  boundsOf,
  firstInSeason,
  keepStopAhead,
  supportsBounds,
  timesLeft,
  withBounds,
} from './RepeatBounds.js'
import {
  firstMatchingDay,
  isCustomFrequency,
  matchesPattern,
} from './RepeatPattern.js'
import { getTaskKind, TASK_KIND } from './TaskDetail.js'

// One shape and one set of rules for a task being edited, whether it is saved
// field by field on its own page or held as a draft on the create page. The
// shape is the one the API returns; toTaskRequest turns it into what it takes.

export { firstMatchingDay, isCustomFrequency }

const DATE_ONLY_TIME = '23:59'
export const DEFAULT_TIME = '18:00'
const DAY_ONLY = 'YYYY-MM-DD'

/** Settings that only make sense together, brought back in line. */
export const applyTaskRules = task => {
  const kind = getTaskKind(task)
  const scheduled = kind === TASK_KIND.ONCE || kind === TASK_KIND.REPEATING
  let next = { ...task }

  if (kind === TASK_KIND.REPEATING && next.nextDueDate) {
    const { season } = boundsOf(next)
    // A new task starts in season. Later on, one date can be moved out of it.
    const start =
      season && !next.id && firstInSeason(next, next.nextDueDate, season)
    if (start) next.nextDueDate = start.toISOString()
    next = keepStopAhead(next)
  }
  if (kind === TASK_KIND.ALWAYS) next.nextDueDate = null
  if (kind !== TASK_KIND.TRIGGER) next.thingChore = null
  if (kind !== TASK_KIND.REPEATING) next.isRolling = false
  // A deadline counts from a fixed due date.
  if (next.isRolling || !(next.deadlineOffset > 0)) next.deadlineOffset = null
  // The server rejects reminders on tasks without a schedule.
  if (!scheduled && hasReminders(next)) {
    next.notificationMetadata = { ...next.notificationMetadata, templates: [] }
  }
  if (
    next.notificationMetadata?.adaptiveReminder &&
    !hasAdaptiveReminder(next)
  ) {
    next.notificationMetadata = {
      ...next.notificationMetadata,
      adaptiveReminder: false,
    }
  }
  next.notification = hasReminders(next)
  if (!next.nextDueDate || !(next.completionWindow > 0)) {
    next.completionWindow = null
  }

  const assignees = next.assignees || []
  next.assignees = assignees
  const strategy = normalizeAssignStrategy(next.assignStrategy)
  const inPool = assignees.some(person => person.userId === next.assignedTo)
  if (assignees.length === 0 || strategy === 'no_assignee') {
    // Someone can still hold an "anyone" task; unrelated edits leave them be.
    const keepsHolder =
      strategy === 'no_assignee' && (assignees.length === 0 || inPool)
    next.assignStrategy = 'no_assignee'
    next.assignedTo = keepsHolder ? (next.assignedTo ?? null) : null
  } else {
    // A strategy picks who gets the *next* occurrence; with one person, or no
    // next occurrence, there is nothing to pick.
    next.assignStrategy =
      assignees.length > 1 && isRepeatingFrequency(next.frequencyType)
        ? strategy || 'keep_last_assigned'
        : 'keep_last_assigned'
    if (!inPool) next.assignedTo = assignees[0].userId
  }
  next.assignmentRotation = buildAssignmentRotation({
    assignees,
    frequencyType: next.frequencyType,
    rotation: next.assignmentRotation,
    strategy: next.assignStrategy,
  })
  return next
}

/**
 * The body for creating or updating a task. The API returns the linked Thing
 * as `thingChore` but reads it back as `thingTrigger`, and detaches it when
 * that is missing, so sending a fetched task back untouched loses its trigger.
 */
export const toTaskRequest = (task, { isPlus = false } = {}) => {
  const next = applyTaskRules(task)
  // The caller has just read the latest version, and a stale stamp would make
  // the server refuse the edit.
  delete next.updatedAt
  delete next.adaptivePattern
  const trigger = next.thingChore
  const dueDate = next.nextDueDate
    ? new Date(next.nextDueDate).toISOString()
    : null
  return {
    ...next,
    completionActions: next.completionActions || [],
    description: next.description || '',
    dueDate,
    frequency: Number(next.frequency) || 1,
    frequencyMetadata: next.frequencyMetadata || {},
    labelsV2: next.labelsV2 || [],
    nextDueDate: dueDate,
    ...remindersForPlan(next, isPlus),
    isPrivate: Boolean(next.isPrivate),
    points: next.points > 0 ? next.points : null,
    priority: next.priority ?? 0,
    subTasks: next.subTasks || [],
    thingTrigger: trigger
      ? {
          condition: trigger.condition || '',
          thingID: trigger.thingId,
          triggerState: String(trigger.triggerState),
        }
      : null,
  }
}

const currentTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/**
 * A due date and what later occurrences need from it: the timezone, so their
 * time of day survives daylight saving, and for custom repeats that time.
 */
export const dueDateFields = (task, date) => {
  const nextDueDate = date ? new Date(date).toISOString() : null
  if (!date || getTaskKind(task) !== TASK_KIND.REPEATING) return { nextDueDate }
  return {
    frequencyMetadata: {
      ...task.frequencyMetadata,
      ...(isCustomFrequency(task.frequencyType) && {
        time: moment(date).format(),
      }),
      timezone: currentTimezone(),
    },
    nextDueDate,
  }
}

/**
 * Moves only this occurrence. A custom repeat keeps its own time of day, so
 * putting one off until tonight doesn't move all the ones after it.
 */
export const rescheduleFields = (task, date) => {
  const fields = dueDateFields(task, date)
  return isCustomFrequency(task.frequencyType) && task.frequencyMetadata?.time
    ? { nextDueDate: fields.nextDueDate }
    : fields
}

// The time a custom repeat starts from: the one it already has, as this
// occurrence may have been moved, or else the due date's.
export const initialRepeatTime = task => {
  if (task.frequencyMetadata?.time && isCustomFrequency(task.frequencyType)) {
    return task.frequencyMetadata.time
  }
  const due = task.nextDueDate ? moment(task.nextDueDate) : null
  if (due && due.format('HH:mm') !== DATE_ONLY_TIME) return due.format()
  return moment(
    `${moment().format(DAY_ONLY)}T${due ? DATE_ONLY_TIME : DEFAULT_TIME}`,
  ).format()
}

/** i18n key of what is missing from a repeat, or null when it can be saved. */
export const getRepeatError = ({
  frequency,
  frequencyMetadata,
  frequencyType,
}) => {
  const metadata = frequencyMetadata || {}
  if (frequencyType === 'interval' && !(Number(frequency) > 0)) {
    return 'taskPage.repeat.errInterval'
  }
  if (frequencyType === 'days_of_the_week') {
    if (!metadata.days?.length) return 'choreEdit.errSelectDayOfWeek'
    if (
      metadata.weekPattern === 'week_of_month' &&
      !metadata.occurrences?.length
    ) {
      return 'choreEdit.errSelectDayOccurrence'
    }
  }
  if (frequencyType === 'day_of_the_month' && !metadata.months?.length) {
    return 'choreEdit.errSelectMonth'
  }
  return null
}

// When it ends and its time of year aren't up to the pattern, so they stay. A
// time of year that the new pattern never falls in can't.
const keepBounds = (task, fields) => {
  const next = { ...task, ...fields }
  const { season, stop } = boundsOf({
    ...next,
    frequencyMetadata: task.frequencyMetadata,
  })
  if (!supportsBounds(next) || (!season && !stop)) return fields
  const fits =
    season && next.nextDueDate && firstInSeason(next, next.nextDueDate, season)
  return {
    ...fields,
    ...boundsFields(next, { season: fits ? season : null, stop }),
  }
}

/** Everything a change of repeat touches, ready to save together. */
export const repeatFields = (task, repeat) =>
  keepBounds(task, patternFields(task, repeat))

const patternFields = (task, repeat) => {
  const { frequency, frequencyMetadata, frequencyType, isRolling } = repeat
  const kind = getTaskKind(repeat)
  const fields = {
    frequency: Number(frequency) || 1,
    frequencyMetadata: frequencyMetadata || {},
    frequencyType,
    isRolling: kind === TASK_KIND.REPEATING && Boolean(isRolling),
    thingChore: kind === TASK_KIND.TRIGGER ? repeat.thingChore : null,
  }
  if (kind === TASK_KIND.ALWAYS) return { ...fields, nextDueDate: null }
  if (kind === TASK_KIND.TRIGGER) {
    // The Thing sets the date from here on.
    return getTaskKind(task) === kind
      ? fields
      : { ...fields, nextDueDate: null }
  }
  if (kind === TASK_KIND.ONCE) return fields

  // A due day the new pattern skips moves to the next one it keeps.
  const due = task.nextDueDate ? moment(task.nextDueDate) : null
  const day =
    due && matchesPattern(due, repeat)
      ? due
      : firstMatchingDay(repeat, due || moment())
  if (isCustomFrequency(frequencyType)) {
    const time = moment(frequencyMetadata?.time || initialRepeatTime(task))
    const dateOnly = time.format('HH:mm') === DATE_ONLY_TIME
    const due = moment(
      `${day.format(DAY_ONLY)}T${time.format('HH:mm')}:${dateOnly ? '59' : '00'}`,
    )
    return {
      ...fields,
      ...dueDateFields({ ...task, ...fields }, due.toDate()),
    }
  }
  return {
    ...fields,
    ...dueDateFields(
      { ...task, ...fields },
      task.nextDueDate || moment(`${day.format(DAY_ONLY)}T23:59:59`).toDate(),
    ),
  }
}

// Everything the task page can change. Undo puts back all of it, because one
// choice can pull others along (no repeat means no rotation, for example).
const EDITABLE_FIELDS = [
  'assignStrategy',
  'assignedTo',
  'assignees',
  'assignmentRotation',
  'completionActions',
  'completionWindow',
  'deadlineOffset',
  'description',
  'frequency',
  'frequencyMetadata',
  'frequencyType',
  'isActive',
  'isPrivate',
  'isRolling',
  'labelsV2',
  'name',
  'nextDueDate',
  'notification',
  'notificationMetadata',
  'points',
  'priority',
  'project',
  'projectId',
  'requireApproval',
  'subTasks',
  'thingChore',
]

export const changedFields = (before, after) =>
  Object.fromEntries(
    EDITABLE_FIELDS.filter(
      key =>
        JSON.stringify(before[key] ?? null) !==
        JSON.stringify(after[key] ?? null),
    ).map(key => [key, before[key] ?? null]),
  )

export const nextSubTaskId = (subTasks = []) =>
  Math.min(0, ...subTasks.map(item => item.id)) - 1

const EMPTY_TASK = {
  completionActions: [],
  description: '',
  frequency: 1,
  frequencyMetadata: {},
  frequencyType: 'once',
  isActive: true,
  labelsV2: [],
  name: '',
  nextDueDate: null,
  notificationMetadata: { templates: [] },
  priority: 0,
  subTasks: [],
}

/**
 * A blank task. `defaults` holds who new tasks go to and who sees them, as
 * last saved on this device; without it they go to their creator.
 */
export const newTask = ({ defaults = {}, project = null, userId }) => {
  const usual = filterMembersForProject(defaults.assignees, project)
  const assignees = defaults.anyone ? [] : usual.length ? usual : [{ userId }]
  return applyTaskRules({
    ...EMPTY_TASK,
    assignedTo: assignees[0]?.userId ?? null,
    assignees,
    assignStrategy: assignees.length ? 'keep_last_assigned' : 'no_assignee',
    isPrivate: Boolean(defaults.isPrivate || project?.isPrivate),
    project,
    projectId: project?.id ?? null,
  })
}

/** A new task with another one's settings and none of its progress. */
export const copyTask = (source, name) => {
  const copy = Object.fromEntries(
    EDITABLE_FIELDS.filter(key => source[key] != null).map(key => [
      key,
      source[key],
    ]),
  )
  const { season, stop } = boundsOf(source)
  const left = timesLeft(source)
  const isPast = stop?.date && moment().format(DAY_ONLY) > stop.date
  return applyTaskRules({
    ...EMPTY_TASK,
    ...copy,
    // What is left to do is left for the copy too, unless that is nothing.
    ...(stop && {
      frequencyMetadata: withBounds(source.frequencyMetadata, {
        season,
        stop: left > 0 ? { limit: left } : stop.limit || isPast ? null : stop,
      }),
    }),
    isActive: true,
    name,
    subTasks: (source.subTasks || []).map(item => ({
      ...item,
      completedAt: null,
      completedBy: null,
      id: -item.id,
      parentId: item.parentId ? -item.parentId : null,
    })),
  })
}

/** Steps worth keeping: named ones, and not under a parent left blank. */
export const namedSubTasks = (subTasks = []) => {
  const byId = new Map(subTasks.map(item => [item.id, item]))
  const keep = item =>
    Boolean(item?.name.trim()) &&
    (!item.parentId || keep(byId.get(item.parentId)))
  return subTasks.filter(keep)
}
