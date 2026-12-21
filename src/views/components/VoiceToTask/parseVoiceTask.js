import * as chrono from 'chrono-node'
import moment from 'moment'

import { sanitizeRemindersForPlan } from '../../../utils/entitlements'
import { isPlusAccount } from '../../../utils/Helpers'
import {
  isUsableRepeat,
  normalizeRepeat,
  parsedSchedule,
} from '../../../utils/QuickAddDraft'
import { generateUUID } from '../../../utils/UUID'
import {
  parseAssignees,
  parseDueDate,
  parseLabels,
  parsePoints,
  parsePriority,
  parseRepeatV2,
} from '../CustomParsers'

// Parses one sentence into a structured task. Typed (AddTaskModal) and spoken
// input both go through here, so they stay consistent.

const parseRepeat = sentence => {
  const repeat = parseRepeatV2(sentence)
  return isUsableRepeat(normalizeRepeat(repeat.result))
    ? repeat
    : { highlight: [], result: null }
}

// The days of "every monday and friday at 9am" say how it repeats, not when it
// is due. Blanked rather than cut, so highlights keep their place.
const withoutRepeatDays = (sentence, { highlight, result }) =>
  result?.frequencyType === 'days_of_the_week'
    ? highlight.reduce(
        (text, { end, start }) =>
          text.slice(0, start) + ' '.repeat(end - start) + text.slice(end),
        sentence,
      )
    : sentence

const mapMembersForParsing = members =>
  members.map(member => ({
    userId: member.userId,
    username:
      member.username || member.displayName?.toLowerCase().replace(/\s+/g, ''),
    displayName: member.displayName,
    name: member.displayName,
    id: member.userId,
  }))

// Merge overlapping highlight ranges, higher parser priority wins.
const resolveHighlights = ({
  assignees,
  dueDate,
  labels,
  points,
  priority,
  repeat,
}) => {
  const all = []
  repeat?.forEach(h => all.push({ ...h, type: 'repeat', rank: 60 }))
  priority?.forEach(h => all.push({ ...h, type: 'priority', rank: 50 }))
  points?.forEach(h => all.push({ ...h, type: 'points', rank: 45 }))
  assignees?.forEach(h => all.push({ ...h, type: 'assignee', rank: 40 }))
  labels?.forEach(h => all.push({ ...h, type: 'label', rank: 30 }))
  if (dueDate) all.push({ ...dueDate, type: 'dueDate', rank: 20 })

  all.sort((a, b) => a.start - b.start)
  const resolved = []
  for (const current of all) {
    const previous = resolved[resolved.length - 1]
    if (previous && current.start < previous.end) {
      if (current.rank > previous.rank) {
        resolved.pop()
        resolved.push(current)
      }
    } else {
      resolved.push(current)
    }
  }
  return resolved
}

export const parseVoiceTask = (
  sentence,
  { currentUserId = null, members = [], userLabels = [] } = {},
) => {
  const assigneesForParsing = mapMembersForParsing(members)

  const priority = parsePriority(sentence)
  const points = parsePoints(sentence)
  const labels = parseLabels(sentence, userLabels)
  const assigneesResult = parseAssignees(sentence, assigneesForParsing)
  const repeat = parseRepeat(sentence)
  const dueDateParsed = parseDueDate(
    withoutRepeatDays(sentence, repeat),
    chrono,
  )

  // Sequential cleanup: each step works on what the previous one left.
  let cleaned = sentence
  if (priority.result) cleaned = priority.cleanedSentence
  if (points.result) {
    const reparse = parsePoints(cleaned)
    if (reparse.result) cleaned = reparse.cleanedSentence
  }
  if (labels.result) {
    const reparse = parseLabels(cleaned, userLabels)
    if (reparse.result) cleaned = reparse.cleanedSentence
  }
  if (assigneesResult.result) {
    const reparse = parseAssignees(cleaned, assigneesForParsing)
    if (reparse.result) cleaned = reparse.cleanedSentence
  }
  if (repeat.result) {
    const reparse = parseRepeat(cleaned)
    if (reparse.result) cleaned = reparse.cleanedSentence
  }
  if (dueDateParsed.result) {
    const reparse = parseDueDate(cleaned, chrono)
    if (reparse.result) cleaned = reparse.cleanedSentence
  }

  let dueDate = null
  if (dueDateParsed.result) {
    const due = moment(dueDateParsed.result)
    // "15th of every month at 9am": the repeat has the day, the rest the time.
    if (repeat.dueDate && dueDateParsed.isTimeOnly) {
      const day = moment(repeat.dueDate)
      due.set({ date: day.date(), month: day.month(), year: day.year() })
    }
    dueDate = due.format('YYYY-MM-DDTHH:mm:ss')
  } else if (repeat.dueDate) {
    dueDate = moment(repeat.dueDate).format('YYYY-MM-DDTHH:mm:ss')
  }

  let assignees = []
  const isAnyone = !!assigneesResult.isAnyone
  if (!isAnyone) {
    if (assigneesResult.result?.length > 0) {
      assignees = assigneesResult.result.map(a => ({ userId: a.userId }))
    } else if (currentUserId) {
      assignees = [{ userId: currentUserId }]
    }
  }

  const labelIds = (labels.result || [])
    .filter(label => label.id)
    .map(label => label.id)

  return {
    raw: sentence,
    title: cleaned.replace(/\s+/g, ' ').trim(),
    priority: priority.result ? parseInt(priority.result, 10) : 0,
    points: points.result ?? null,
    labelIds,
    labelNames: (labels.result || []).map(label => label.name),
    assignees,
    isAnyone,
    frequency: repeat.result,
    frequencyName: repeat.name,
    dueDate,
    dueDateText: dueDateParsed.result ? dueDateParsed.highlight[0].text : '',
    highlights: resolveHighlights({
      repeat: repeat.highlight,
      priority: priority.highlight,
      points: points.highlight,
      assignees: assigneesResult.highlight,
      labels: labels.highlight,
      dueDate: dueDateParsed.result ? dueDateParsed.highlight[0] : null,
    }),
  }
}

// Builds the request for a task created straight from its voice card.
export const buildChorePayload = (
  parsed,
  { notificationTemplates, projectId, sectionId, userProfile },
) => {
  let finalAssignees = parsed.assignees
  let finalAssignedTo = null
  let finalAssignStrategy = 'keep_last_assigned'

  if (parsed.isAnyone) {
    finalAssignees = []
    finalAssignStrategy = 'no_assignee'
  } else if (finalAssignees.length === 0) {
    finalAssignees = [{ userId: userProfile?.id }]
    finalAssignedTo = userProfile?.id
  } else {
    finalAssignedTo = finalAssignees[0].userId
  }

  const { thingChore: _thing, ...schedule } = parsedSchedule(
    { frequencyType: 'once', nextDueDate: null },
    parsed,
  )

  const chore = {
    name: parsed.title,
    description: null,
    assignees: finalAssignees,
    assignedTo: finalAssignedTo,
    assignStrategy: finalAssignStrategy,
    isRolling: false,
    labelsV2: parsed.labelIds,
    priority: parsed.priority || 0,
    points: parsed.points ?? null,
    deadlineOffset: null,
    completionWindow: null,
    requireApproval: false,
    isPrivate: false,
    status: 0,
    frequencyType: 'once',
    frequencyMetadata: {},
    notification: false,
    notificationMetadata: {},
    subTasks: null,
    projectId: projectId === 'default' ? null : projectId,
    sectionId: projectId === 'default' ? null : (sectionId ?? null),
    draftId: generateUUID(),
    ...schedule,
    // The server reads nextDueDate; dueDate is what older code shows.
    dueDate: schedule.nextDueDate ?? null,
    nextDueDate: schedule.nextDueDate ?? null,
  }

  // A per-task override from the voice card wins over the account default;
  // an override of [] is a deliberate "no reminders", not a missing value.
  const templates =
    parsed.notificationMetadata?.templates ?? notificationTemplates

  // Every plan gets reminders, capped to the plan's allowance. The flag is what
  // makes the backend schedule them, so metadata alone is not enough.
  const planReminders = sanitizeRemindersForPlan(
    templates,
    isPlusAccount(userProfile),
  )
  const hasReminders = planReminders.length > 0

  if (hasReminders && chore.nextDueDate) {
    chore.notification = true
    chore.notificationMetadata = { templates: planReminders }
  }

  return chore
}
