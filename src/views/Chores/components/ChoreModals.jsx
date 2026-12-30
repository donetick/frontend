import { Capacitor } from '@capacitor/core'
import { useTranslation } from 'react-i18next'

import { useChorePermissions } from '../../../hooks/useChorePermissions'
import { absoluteAppUrl } from '../../../utils/BasePath'
import DueDatePickerModal, {
  combineDueDate,
  splitDueDate,
} from '../../components/DueDatePickerModal'
import AssigneeModal from '../../Modals/Inputs/AssigneeModal'
import DateModal from '../../Modals/Inputs/DateModal'
import NudgeModal from '../../Modals/Inputs/NudgeModal'
import TextModal from '../../Modals/Inputs/TextModal'
import WriteNFCModal from '../../Modals/Inputs/WriteNFCModal'

const getNFCUrl = choreId =>
  Capacitor.getPlatform() === 'android' || Capacitor.getPlatform() === 'ios'
    ? `donetick://chores/${choreId}`
    : absoluteAppUrl(`/chores/${choreId}`)

const ChoreModals = ({
  activeModal,
  membersData,
  modalChore,
  onAssigneeChange,
  onChangeDueDate,
  onClose,
  onCompleteWithNote,
  onCompleteWithPastDate,
  onNudge,
}) => {
  const { t } = useTranslation('chores')
  const permissions = useChorePermissions(modalChore)
  return (
    <>
      {activeModal === 'changeDueDate' && modalChore && (
        <DueDatePickerModal
          open={true}
          key={'changeDueDate' + modalChore.id}
          title={t('modals.changeDueDate')}
          {...splitDueDate(modalChore.nextDueDate)}
          onClose={onClose}
          onApply={parts =>
            onChangeDueDate(combineDueDate(parts)?.toISOString() ?? null)
          }
          onRemove={() => onChangeDueDate(null)}
        />
      )}

      {activeModal === 'completeWithPastDate' && modalChore && (
        <DateModal
          closeOnSave={false}
          isOpen={true}
          key={'completedInPast' + modalChore.id}
          current={modalChore.nextDueDate}
          title={t('modals.completePast')}
          onClose={onClose}
          onSave={onCompleteWithPastDate}
        />
      )}

      {activeModal === 'changeAssignee' && modalChore && (
        <AssigneeModal
          isOpen={true}
          members={(membersData?.res || []).filter(
            member =>
              permissions.edit ||
              modalChore.assignees?.some(a => a.userId === member.userId),
          )}
          canEdit={permissions.edit}
          assignedTo={modalChore.assignedTo}
          title={t('modals.delegate')}
          onClose={onClose}
          onSave={onAssigneeChange}
        />
      )}

      {activeModal === 'completeWithNote' && modalChore && (
        <TextModal
          closeOnSave={false}
          isOpen={true}
          title={t('modals.addNote')}
          onClose={onClose}
          okText={t('modals.complete')}
          onSave={onCompleteWithNote}
        />
      )}

      {activeModal === 'writeNFC' && modalChore && (
        <WriteNFCModal
          config={{
            isOpen: true,
            url: getNFCUrl(modalChore.id),
            onClose: onClose,
          }}
        />
      )}

      {activeModal === 'nudge' && modalChore && (
        <NudgeModal
          config={{
            isOpen: true,
            choreId: modalChore.id,
            onClose: onClose,
            onConfirm: onNudge,
          }}
        />
      )}
    </>
  )
}

export default ChoreModals
