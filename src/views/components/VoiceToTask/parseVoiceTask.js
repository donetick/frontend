import moment from 'moment'

import { sanitizeRemindersForPlan } from '../../../utils/entitlements'
import { isPlusAccount } from '../../../utils/Helpers'
import { parsedSchedule } from '../../../utils/QuickAddDraft'
import { parseTaskText } from '../../../utils/taskParser'
import { generateUUID } from '../../../utils/UUID'

// Parses one sentence into a structured task. Typed (AddTaskModal) and spoken
// input both go through here, so they stay consistent.
export const parseVoiceTask = (
  sentence,
  { currentUserId = null, ignored = [], members = [], userLabels = [] } = {},
) => {
  const parsed = parseTaskText(sentence, {
    ignored,
    labels: userLabels,
    members,
  })

  let assignees = parsed.assignees.map(({ userId }) => ({ userId }))
  if (!parsed.isAnyone && assignees.length === 0 && currentUserId) {
    assignees = [{ userId: currentUserId }]
  }

  return {
    raw: sentence,
    title: parsed.title,
    priority: parsed.priority,
    points: parsed.points,
    labelIds: parsed.labels.filter(({ id }) => id).map(({ id }) => id),
    labelNames: parsed.labels.map(({ name }) => name),
    assignees,
    isAnyone: parsed.isAnyone,
    frequency: parsed.repeat?.value ?? null,
    frequencyName: parsed.repeat?.name ?? null,
    repeatLength: parsed.repeat?.length ?? null,
    dueDate: parsed.dueDate
      ? moment(parsed.dueDate).format('YYYY-MM-DDTHH:mm:ss')
      : null,
    highlights: parsed.highlights,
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
