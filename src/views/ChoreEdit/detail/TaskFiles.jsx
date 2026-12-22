import { Button } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import Section from './Section'
import TaskAttachments from './TaskAttachments'

const TaskFiles = ({ attachments, canEdit, choreId, onRemove }) => {
  const { t } = useTranslation('common')
  const [editing, setEditing] = useState(false)
  if (!attachments?.length) return null

  return (
    <Section
      title={t('attachments')}
      aside={
        canEdit && (
          <Button
            size='sm'
            variant='plain'
            onClick={() => setEditing(value => !value)}
            sx={{ minHeight: 44, mx: -1, px: 1 }}
          >
            {t(editing ? 'done' : 'edit')}
          </Button>
        )
      }
    >
      <TaskAttachments
        attachments={attachments}
        choreId={choreId}
        onRemove={editing ? onRemove : undefined}
      />
    </Section>
  )
}

export default TaskFiles
