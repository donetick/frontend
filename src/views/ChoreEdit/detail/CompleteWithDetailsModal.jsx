import { Box, Input, Typography } from '@mui/joy'
import moment from 'moment'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../../components/common/AppModal'
import ModalActions from '../../../components/common/ModalActions'
import { useThemeSkin } from '../../../contexts/ThemeSkinContext'
import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'
import RichTextField from '../../components/richText/RichTextField'
import Pills from './sheets/Pills'

const INPUT_FORMAT = 'YYYY-MM-DDTHH:mm'
const NOW = 'now'
const EARLIER = 'earlier'

const NoteField = props => {
  const ref = useRef(null)
  const isMobile = useResponsiveQuery('mobile')
  const [autoFocus] = useState(!isMobile)
  // Not on phones, where the keyboard would cover the rest of the sheet.
  useLayoutEffect(() => {
    if (autoFocus) ref.current?.focus()
  }, [autoFocus])
  return <RichTextField {...props} ref={ref} />
}

/**
 * The less common ways to finish a task: leave a note, or say it was done
 * earlier. Mounted only while open, so every visit starts blank.
 */
const CompleteWithDetailsModal = ({ choreId, onClose, onComplete }) => {
  const { t } = useTranslation('chores')
  const { skin } = useThemeSkin()
  const [note, setNote] = useState('')
  const [when, setWhen] = useState(NOW)
  const [completedAt, setCompletedAt] = useState('')
  const isEarlier = when === EARLIER
  const latest = moment().format(INPUT_FORMAT)

  return (
    <AppModal
      open
      onClose={onClose}
      // A stray click outside shouldn't throw away what was typed.
      closeOnBackdrop={!note}
      showHandle
      title={t('choreView.markAsDone')}
      footer={
        <ModalActions
          secondary={{ label: t('common:cancel'), onClick: onClose }}
          primary={{
            // Same color as the button that opened this.
            color: skin === 'default' ? 'success' : 'primary',
            disabled: isEarlier && (!completedAt || completedAt > latest),
            label: t('choreView.markAsDone'),
            onClick: () =>
              onComplete({
                // Without a date the server stamps the moment it arrives.
                completedDate: isEarlier ? completedAt : null,
                note: note || null,
              }),
          }}
        />
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <NoteField
          ariaLabel={t('choreView.addNote')}
          entityId={choreId}
          entityType='chore_completion_note'
          placeholder={t('choreView.notePlaceholder')}
          value={note}
          onChange={setNote}
        />
        <Box>
          <Typography level='title-sm' sx={{ mb: 1 }}>
            {t('choreView.completedAt')}
          </Typography>
          <Pills
            aria-label={t('choreView.completedAt')}
            options={[
              { label: t('choreView.completedNow'), value: NOW },
              { label: t('choreView.completedEarlier'), value: EARLIER },
            ]}
            value={when}
            onChange={choice => {
              setWhen(choice)
              // Something to adjust rather than a blank date.
              if (!completedAt) setCompletedAt(latest)
            }}
          />
          {isEarlier && (
            <Input
              type='datetime-local'
              value={completedAt}
              slotProps={{
                input: {
                  'aria-label': t('choreView.completedAt'),
                  max: latest,
                },
              }}
              onChange={event => setCompletedAt(event.target.value)}
              sx={{ mt: 1.5 }}
            />
          )}
        </Box>
      </Box>
    </AppModal>
  )
}

export default CompleteWithDetailsModal
