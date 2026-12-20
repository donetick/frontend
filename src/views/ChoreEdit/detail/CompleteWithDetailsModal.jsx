import { Box, FormControl, FormLabel, Input } from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../../components/common/AppModal'
import ModalActions from '../../../components/common/ModalActions'
import { useThemeSkin } from '../../../contexts/ThemeSkinContext'
import RichTextEditor from '../../components/RichTextEditor'

const INPUT_FORMAT = 'YYYY-MM-DDTHH:mm'

/**
 * The less common ways to finish a task: leave a note, or say it was done
 * earlier. Mounted only while open, so every visit starts from "now".
 */
const CompleteWithDetailsModal = ({ choreId, onClose, onComplete }) => {
  const { t } = useTranslation('chores')
  const { skin } = useThemeSkin()
  const [now] = useState(() => moment().format(INPUT_FORMAT))
  const [note, setNote] = useState('')
  const [completedAt, setCompletedAt] = useState(now)

  return (
    <AppModal
      open
      onClose={onClose}
      title={t('choreView.markAsDone')}
      footer={
        <ModalActions
          secondary={{ label: t('choreView.cancel'), onClick: onClose }}
          primary={{
            // Same color as the button that opened this.
            color: skin === 'default' ? 'success' : 'primary',
            disabled: !completedAt || completedAt > now,
            label: t('choreView.markAsDone'),
            onClick: () =>
              onComplete({
                // Left alone, the server stamps the real moment instead of
                // the minute this sheet was opened.
                completedDate: completedAt === now ? null : completedAt,
                note: note || null,
              }),
          }}
        />
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <FormControl>
          <FormLabel>{t('choreView.completedAt')}</FormLabel>
          <Input
            type='datetime-local'
            value={completedAt}
            slotProps={{ input: { max: now } }}
            onChange={event => setCompletedAt(event.target.value)}
          />
        </FormControl>
        <FormControl>
          <FormLabel>{t('choreView.addNote')}</FormLabel>
          <RichTextEditor
            value={note}
            onChange={setNote}
            entityId={choreId}
            entityType='chore_completion_note'
            placeholder={t('choreView.notePlaceholder')}
          />
        </FormControl>
      </Box>
    </AppModal>
  )
}

export default CompleteWithDetailsModal
