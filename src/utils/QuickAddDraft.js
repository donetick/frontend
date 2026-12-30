import moment from 'moment'

import { withDefaultReminders } from './ReminderDefaults.js'
import {
  boundsOf,
  keepStopAhead,
  lastDayOfLength,
  withBounds,
} from './RepeatBounds.js'
import { getTaskKind, TASK_KIND } from './TaskDetail.js'
import {
  applyTaskRules,
  dueDateFields,
  firstMatchingDay,
  getRepeatError,
  isCustomFrequency,
  repeatFields,
} from './TaskDraft.js'

// Turns what was typed or spoken in Quick Add into fields of a task draft.

const SIMPLE_REPEATS = {
  days: 'daily',
  months: 'monthly',
  weeks: 'weekly',
  years: 'yearly',
}

/** A typed repeat, written the way the repeat picker would save it. */
export const normalizeRepeat = repeat => {
  if (!repeat) return null
  // The parser stamps the current time, which nobody asked for.
  const { time: _time, ...metadata } = repeat.frequencyMetadata || {}
  if (metadata.unit) metadata.unit = `${metadata.unit.replace(/s$/, '')}s`
  if (metadata.days) metadata.days = metadata.days.map(d => d.toLowerCase())
  if (metadata.months) {
    metadata.months = metadata.months.map(month => month.toLowerCase())
  }
  const simple =
    repeat.frequencyType === 'interval' &&
    Number(repeat.frequency) === 1 &&
    SIMPLE_REPEATS[metadata.unit]
  return simple
    ? {
        frequency: 1,
        frequencyMetadata: withBounds({}, boundsOf(repeat)),
        frequencyType: simple,
      }
    : { ...repeat, frequencyMetadata: metadata }
}

/** Words like "2 of those" look like a repeat but don't amount to one. */
export const isUsableRepeat = repeat =>
  Boolean(repeat) && !getRepeatError(repeat)

/** The due date and repeat of parsed text, agreeing on the time of day. */
export const parsedSchedule = (task, { dueDate, frequency, repeatLength }) => {
  const normalized = normalizeRepeat(frequency)
  const repeat = isUsableRepeat(normalized) ? normalized : null
  let due = dueDate ? moment(dueDate) : null
  if (repeat && !due && !task.nextDueDate) {
    due = firstMatchingDay(repeat).endOf('day').milliseconds(0)
  }
  const fields = due ? dueDateFields(task, due.toDate()) : {}
  if (!repeat) return fields
  const next = { ...task, ...fields }
  const typed = boundsOf(repeat)
  if (!typed.season && !typed.stop) {
    return { ...fields, ...repeatFields(next, repeat) }
  }
  // A length read without a date counts from the one the task already has.
  if (typed.stop?.date && repeatLength && !due) {
    const first = firstMatchingDay(repeat, task.nextDueDate)
    typed.stop = {
      date: lastDayOfLength(first, repeatLength).format('YYYY-MM-DD'),
    }
  }
  // Limits in the text win over ones the task already had.
  const current = boundsOf({
    ...repeat,
    frequencyMetadata: task.frequencyMetadata,
  })
  next.frequencyMetadata = withBounds(next.frequencyMetadata, {
    season: typed.season || current.season,
    stop: typed.stop || current.stop,
  })
  // A date picked on a voice card can be past the end that was said.
  return keepStopAhead({ ...fields, ...repeatFields(next, repeat) })
}

const scheduleFields = (task, parsed, { isPlus }) =>
  withDefaultReminders(task, parsedSchedule(task, parsed), { isPlus })

// A voice card has a due date and a repeat picker, and both can set the time
// of day. The due date holds it, so whichever was used last wins.

/** What the repeat picker of a voice card opens with. */
export const cardRepeatValue = ({ dueDate, frequency }) => {
  const repeat = normalizeRepeat(frequency)
  if (!repeat || !dueDate) return repeat
  return {
    ...repeat,
    frequencyMetadata: {
      ...repeat.frequencyMetadata,
      time: moment(dueDate).format(),
    },
  }
}

/** The card's fields after picking a repeat. */
export const cardRepeatFields = (frequency, dueDate) => {
  if (!isCustomFrequency(frequency.frequencyType) || getRepeatError(frequency))
    return { frequency }
  const { nextDueDate } = repeatFields({ nextDueDate: dueDate }, frequency)
  return {
    dueDate: moment(nextDueDate).format('YYYY-MM-DDTHH:mm:ss'),
    frequency,
  }
}

const assigneeFields = ({ assignees, isAnyone }, { project }) => ({
  assignedTo: isAnyone ? null : assignees[0].userId,
  assignees: isAnyone ? [] : assignees,
  assignmentRotation: null,
  assignStrategy: isAnyone ? 'no_assignee' : 'keep_last_assigned',
  // Whoever picks it up has to be able to see it.
  ...(isAnyone && { isPrivate: Boolean(project?.isPrivate) }),
})

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

const REPEAT_FIELDS = [
  'frequency',
  'frequencyMetadata',
  'frequencyType',
  'isRolling',
]

// `key` identifies what the text says about a group of fields; '' is nothing.
// `picked` lists the fields that hold a choice made by hand since the text set
// them. Clearing a field is not a choice for something else.
const GROUPS = {
  schedule: {
    fields: scheduleFields,
    key: ({ highlights, raw }) =>
      highlights
        .filter(({ type }) => type === 'repeat' || type === 'dueDate')
        .map(({ end, start }) => raw.slice(start, end).toLowerCase())
        .join('|'),
    picked: (task, changed) => [
      ...(task.nextDueDate && changed('nextDueDate') ? ['nextDueDate'] : []),
      ...(changed('frequencyType') && getTaskKind(task) !== TASK_KIND.ONCE
        ? REPEAT_FIELDS
        : []),
    ],
  },
  assignees: {
    fields: (_task, parsed, context) => assigneeFields(parsed, context),
    key: ({ assignees, isAnyone }) =>
      isAnyone ? 'anyone' : assignees.map(({ userId }) => userId).join(),
    picked: (_task, changed) => {
      const fields = ['assignedTo', 'assignees', 'assignStrategy']
      return fields.some(changed) ? [...fields, 'assignmentRotation'] : []
    },
  },
  labels: {
    fields: (task, { labelIds }, { labels }) => {
      const current = task.labelsV2 || []
      const added = labels.filter(
        ({ id }) =>
          labelIds.includes(id) && !current.some(label => label.id === id),
      )
      return { labelsV2: [...current, ...added] }
    },
    key: ({ labelIds }) => labelIds.join(),
    // Labels are only ever added to, so none of them is in the way.
    picked: () => [],
  },
  points: {
    fields: (_task, { points }) => ({ points }),
    key: ({ points }) => (points > 0 ? String(points) : ''),
    picked: ({ points }, changed) =>
      points > 0 && changed('points') ? ['points'] : [],
  },
  priority: {
    fields: (_task, { priority }) => ({ priority }),
    key: ({ priority }) => (priority > 0 ? String(priority) : ''),
    picked: ({ priority }, changed) =>
      priority > 0 && changed('priority') ? ['priority'] : [],
  },
}

const pick = (task, keys) =>
  Object.fromEntries(keys.map(key => [key, task[key]]))

const hasLabel = (labels, { id }) => labels?.some(label => label.id === id)

// Puts back what a piece of text had set, except where it was changed since.
const undo = (task, { after, before }) => {
  const next = {
    ...task,
    ...pick(
      before,
      Object.keys(before).filter(key => same(task[key], after[key])),
    ),
  }
  // Labels added by hand don't make the typed ones a choice too.
  if ('labelsV2' in after) {
    next.labelsV2 = (task.labelsV2 || []).filter(
      label =>
        !hasLabel(after.labelsV2, label) || hasLabel(before.labelsV2, label),
    )
  }
  // A date picked since still needs the reminders that came with the first.
  if (next.nextDueDate && !same(next.nextDueDate, before.nextDueDate)) {
    next.notification = task.notification
    next.notificationMetadata = task.notificationMetadata
  }
  return next
}

/**
 * Brings a draft in line with its text. `applied` is what the previous call
 * returned, so words that didn't change leave later choices from the pickers
 * alone, and deleting a word takes back what it had set. Text that changed wins
 * over those choices, unless `keepPicked`: ignoring a word can bring out another
 * one, which nobody just typed.
 */
export const applyParsedText = (task, parsed, applied, context) => {
  let next = { ...task, name: parsed.title }
  const nextApplied = {}
  for (const [group, { fields, key, picked }] of Object.entries(GROUPS)) {
    const previous = applied[group]
    const text = key(parsed)
    if (text === (previous?.key ?? '')) {
      if (previous) nextApplied[group] = previous
      continue
    }
    const kept =
      previous && context.keepPicked
        ? picked(
            next,
            field =>
              field in previous.after &&
              !same(next[field], previous.after[field]),
          )
        : []
    if (previous) next = undo(next, previous)
    // A repeat chosen in the picker still needs a date to start from.
    if (
      group === 'schedule' &&
      !text &&
      !next.nextDueDate &&
      getTaskKind(next) === TASK_KIND.REPEATING
    ) {
      next = { ...next, ...parsedSchedule(next, { frequency: next }) }
    }
    if (text) {
      const change = fields(next, parsed, context)
      for (const field of kept) delete change[field]
      const keys = Object.keys(change)
      const changed = applyTaskRules({ ...next, ...change })
      nextApplied[group] = {
        after: pick(changed, keys),
        before: pick(next, keys),
        key: text,
      }
      next = changed
    }
  }
  return { applied: nextApplied, task: applyTaskRules(next) }
}

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }

/** Text read from a photo as a description, which is stored as HTML. */
export const photoDescriptionHtml = text =>
  String(text)
    .trim()
    .split(/\s*\n\s*/)
    .map(
      line => `<p>${line.replace(/[&<>]/g, char => HTML_ENTITIES[char])}</p>`,
    )
    .join('')

/**
 * The day read from a photo, or null. Only the calendar day counts: parsed as
 * a Date, "2030-05-02" is midnight UTC, the day before in western timezones.
 */
export const photoDueDay = value => {
  if (!value) return null
  const [isoDay] = String(value).match(/^\d{4}-\d{2}-\d{2}/) || []
  const day = isoDay
    ? moment(isoDay, 'YYYY-MM-DD', true)
    : moment(new Date(value))
  return day.isValid() ? day : null
}

/** Choices made on a voice card, which win over what was said. */
export const voiceOverrideFields = (task, overrides, context) => {
  const fields = {}
  if ('priority' in overrides) fields.priority = overrides.priority || 0
  if ('labelIds' in overrides) {
    fields.labelsV2 = context.labels.filter(({ id }) =>
      overrides.labelIds?.includes(id),
    )
  }
  if ('assignees' in overrides || 'isAnyone' in overrides) {
    const { assignees, isAnyone } = overrides
    if (isAnyone || assignees?.length) {
      Object.assign(fields, assigneeFields({ assignees, isAnyone }, context))
    }
  }
  if ('dueDate' in overrides) {
    Object.assign(
      fields,
      withDefaultReminders(
        task,
        dueDateFields(
          task,
          overrides.dueDate ? moment(overrides.dueDate).toDate() : null,
        ),
        context,
      ),
    )
  }
  if ('frequency' in overrides) {
    const repeat = normalizeRepeat(overrides.frequency) || {
      frequencyType: 'once',
    }
    Object.assign(
      fields,
      withDefaultReminders(
        task,
        repeatFields({ ...task, ...fields }, repeat),
        context,
      ),
    )
  }
  if ('notificationMetadata' in overrides) {
    fields.notificationMetadata = overrides.notificationMetadata || {
      templates: [],
    }
  }
  return fields
}
