import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionHeaderButton } from '../../../components/common/SectionHeader'
import { useImpersonateUser } from '../../../contexts/ImpersonateUserContext'
import { canPlan } from '../../../utils/CatchUp'
import { canEditChore } from '../../../utils/ChoreAccess'
import CatchUpSheet from '../components/CatchUpSheet'

export function useCatchUp({
  ActionButton = SectionHeaderButton,
  chores,
  disabled,
  members,
  overdue,
  userId,
}) {
  const { t } = useTranslation('chores')
  const { impersonatedUser } = useImpersonateUser()
  const [planning, setPlanning] = useState(null)

  // Rotation members can see future turns. Only plan the current person's work.
  const mine = task => String(task.assignedTo) === String(userId)
  const candidates =
    disabled || impersonatedUser || !userId
      ? []
      : overdue.filter(
          task =>
            mine(task) && canPlan(task) && canEditChore(task, userId, members),
        )

  return {
    action: candidates.length > 0 && (
      <ActionButton
        aria-description={t('catchUp.start', { count: candidates.length })}
        aria-haspopup='dialog'
        onClick={() => setPlanning(candidates)}
      >
        {t('catchUp.title')}
      </ActionButton>
    ),
    // Keep the sheet independent of the section. Saving can empty that section.
    sheet: planning && !impersonatedUser && (
      <CatchUpSheet
        tasks={planning}
        workload={chores.filter(mine)}
        onClose={() => setPlanning(null)}
      />
    ),
  }
}
