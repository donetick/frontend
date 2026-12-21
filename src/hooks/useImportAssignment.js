import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// Starts with the current user. Choices that a project change makes ineligible
// are dropped on read, so switching back restores them.
export function useImportAssignment({ members, userId }) {
  const { t } = useTranslation('chores')
  const [selectedUserIds, setSelectedUserIds] = useState(null)
  const [anyone, setAnyone] = useState(false)
  const [strategy, setStrategy] = useState('keep_last_assigned')
  const [initialAssignee, setInitialAssignee] = useState(null)
  const userIds = (selectedUserIds ?? [userId]).filter(id =>
    members.some(member => member.userId === id),
  )
  const assignedTo = userIds.includes(initialAssignee)
    ? initialAssignee
    : userIds[0]
  const nameOf = id => {
    const member = members.find(member => member.userId === id)
    return member?.displayName || member?.username || t('assignee.unknown')
  }
  return {
    assignment: { anyone, userIds, assignedTo, strategy },
    invalid: !anyone && !userIds.length,
    nameOf,
    summary: anyone ? t('assignee.anyone') : userIds.map(nameOf).join(', '),
    fieldProps: {
      anyone,
      assignedTo,
      members,
      strategy,
      userIds,
      onAnyoneChange: setAnyone,
      onAssignedToChange: setInitialAssignee,
      onStrategyChange: setStrategy,
      onUserIdsChange: setSelectedUserIds,
    },
  }
}
