// The pool on a rotating task includes future assignees. The current turn
// takes precedence, with the shared list as a fallback when no one is named.
export const isAssignedToUser = (chore, userId) => {
  if (userId == null) return false
  if (chore.assignedTo) return String(chore.assignedTo) === String(userId)
  return Boolean(
    chore.assignees?.some(person => String(person.userId) === String(userId)),
  )
}

const due = (operator, value = null) => ({ type: 'dueDate', operator, value })
const open = { type: 'status', operator: 'isNot', value: 3 }

// Home counts and the corresponding task-list links use the same conditions.
export const HOME_FILTERS = {
  overdue: [due('isOverdue'), open],
  'due-today': [due('isDueLaterToday'), open],
  'coming-up': [due('isDueTomorrow'), open],
  'pending-approval': [{ type: 'status', operator: 'is', value: 3 }],
  unplanned: [due('hasNoDueDate')],
  'due-next-two-days': [
    due('anyOf', ['isDueLaterToday', 'isDueTomorrow']),
    open,
  ],
  'due-this-week': [due('isDueThisWeek'), open],
}

export const homeTaskFilter = (key, scope) => ({
  conditions: [
    ...HOME_FILTERS[key],
    ...(scope === 'mine'
      ? [{ type: 'assignee', operator: 'is', value: 'assigned_to_me' }]
      : []),
  ],
  operator: 'AND',
})
