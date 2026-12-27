import {
  Box,
  CircularProgress,
  FormControl,
  FormLabel,
  Input,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../components/common/AppModal'
import ModalActions from '../../components/common/ModalActions'
import PermissionDeniedModal from '../../components/common/PermissionDeniedModal'
import { useUpdateChoreHistory } from '../../queries/ChoreQueries'
import { useCircleMembers, useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { canEditChoreHistory } from '../../utils/ChoreAccess'
import { ChoreHistoryStatus } from '../../utils/Chores'
import RichTextField from '../components/richText/RichTextField'

const localDate = date => (date ? moment(date).format('YYYY-MM-DDTHH:mm') : '')

// The inputs only show minutes. Keep the exact timestamp on note-only edits.
const storedDate = (value, original) =>
  value === localDate(original)
    ? (original ?? null)
    : value
      ? moment(value).toISOString()
      : null

function EditHistoryModal({ choreId, choreName, historyRecord, onClose }) {
  const { t } = useTranslation('history')
  const { data: userProfile, isLoading: isUserLoading } = useUserProfile()
  const { data: membersData, isLoading: isMembersLoading } = useCircleMembers()
  const { showSuccess } = useNotification()
  const update = useUpdateChoreHistory()
  const formId = useId()
  const [performedAt, setPerformedAt] = useState(() =>
    localDate(historyRecord.performedAt),
  )
  const [dueDate, setDueDate] = useState(() => localDate(historyRecord.dueDate))
  const [notes, setNotes] = useState(historyRecord.notes || '')
  const [uploading, setUploading] = useState(false)

  if (isUserLoading || isMembersLoading) {
    return (
      <AppModal open onClose={onClose} title={t('common:loading')}>
        <CircularProgress aria-label={t('common:loading')} />
      </AppModal>
    )
  }

  if (
    !canEditChoreHistory(
      historyRecord,
      userProfile?.id,
      membersData?.res || [],
      userProfile?.circleID,
    )
  ) {
    return (
      <PermissionDeniedModal
        open
        onClose={onClose}
        title={t('common:permissionDenied.historyTitle')}
        description={t('common:permissionDenied.historyDescription')}
      />
    )
  }

  const changed =
    notes !== (historyRecord.notes || '') ||
    performedAt !== localDate(historyRecord.performedAt) ||
    dueDate !== localDate(historyRecord.dueDate)
  const canSave =
    changed && !uploading && !update.isPending && Boolean(performedAt)
  const noteLabel = [
    ChoreHistoryStatus.SKIPPED,
    ChoreHistoryStatus.REJECTED,
  ].includes(historyRecord.status)
    ? t('detail.reason')
    : t('edit.note')

  const save = event => {
    event.preventDefault()
    if (!canSave) return
    update.mutate(
      {
        choreId,
        historyId: historyRecord.id,
        historyData: {
          performedAt: storedDate(performedAt, historyRecord.performedAt),
          dueDate: storedDate(dueDate, historyRecord.dueDate),
          notes: notes || null,
        },
      },
      {
        onSuccess: data => {
          onClose()
          showSuccess(
            data?.queued
              ? {
                  title: t('toast.updateQueued.title'),
                  message: t('toast.updateQueued.message'),
                }
              : { title: t('toast.updated.title') },
          )
        },
      },
    )
  }

  return (
    <AppModal
      open
      showHandle
      onClose={update.isPending ? undefined : onClose}
      showCloseButton={!update.isPending}
      closeOnBackdrop={!changed && !uploading}
      title={t('edit.title')}
      description={choreName}
      footer={
        <ModalActions
          secondary={{
            label: t('common:cancel'),
            disabled: update.isPending,
            onClick: onClose,
          }}
          primary={{
            label: t('common:save'),
            type: 'submit',
            form: formId,
            disabled: !canSave,
            loading: update.isPending,
          }}
        />
      }
    >
      <Box
        component='form'
        id={formId}
        onSubmit={save}
        sx={{
          display: 'grid',
          gap: 2.5,
          gridTemplateColumns: 'minmax(0, 1fr)',
        }}
      >
        <Box>
          <Typography level='title-sm' sx={{ mb: 1 }}>
            {noteLabel}
          </Typography>
          <RichTextField
            ariaLabel={noteLabel}
            entityId={choreId}
            entityType='chore_completion_note'
            placeholder={t('chores:choreView.notePlaceholder')}
            value={notes}
            onChange={setNotes}
            onUploadingChange={setUploading}
          />
        </Box>
        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            gridTemplateColumns:
              'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
          }}
        >
          <FormControl required>
            <FormLabel>
              {historyRecord.status === ChoreHistoryStatus.COMPLETED
                ? t('edit.completedDate')
                : t('activities.sort.date')}
            </FormLabel>
            <Input
              type='datetime-local'
              value={performedAt}
              onChange={e => setPerformedAt(e.target.value)}
              sx={{ minHeight: 44 }}
            />
          </FormControl>
          <FormControl>
            <FormLabel>{t('chores:dueDate')}</FormLabel>
            <Input
              type='datetime-local'
              value={dueDate}
              onChange={e => setDueDate(e.target.value)}
              sx={{ minHeight: 44 }}
            />
          </FormControl>
        </Box>
        {update.isError && (
          <Typography role='alert' color='danger' level='body-sm'>
            {t('chores:choreView.saveFailed')}
          </Typography>
        )}
      </Box>
    </AppModal>
  )
}

EditHistoryModal.propTypes = {
  choreId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  choreName: PropTypes.string,
  historyRecord: PropTypes.shape({
    id: PropTypes.number.isRequired,
    performedAt: PropTypes.string,
    dueDate: PropTypes.string,
    notes: PropTypes.string,
    status: PropTypes.number,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
}
export default EditHistoryModal
