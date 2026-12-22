// Shared by Home counts and filters opened from Home.
export const isAssignedToUser = (chore, userId) =>
  userId != null &&
  (String(chore.assignedTo) === String(userId) ||
    Boolean(
      chore.assignees?.some(
        assignee => String(assignee.userId) === String(userId),
      ),
    ))

export const homeOverdueFilter = scope => ({
  conditions: [
    { type: 'dueDate', operator: 'isOverdue', value: null },
    { type: 'status', operator: 'isNot', value: 3 },
    ...(scope === 'mine'
      ? [{ type: 'assignee', operator: 'is', value: 'assigned_to_me' }]
      : []),
  ],
  operator: 'AND',
})
