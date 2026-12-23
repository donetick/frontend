import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import NotificationTemplate from '../../../../components/NotificationTemplate'
import { getDefaultReminders } from '../../../../utils/ReminderDefaults'
import FormSheet from './FormSheet'

// Someone adding a reminder wants one, so the sheet opens with the default
// already in it.
const startingValue = metadata =>
  metadata?.templates?.length ? metadata : { templates: getDefaultReminders() }

const RemindersSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const metadata = task.notificationMetadata
  const [initial] = useState(() => startingValue(metadata))
  const templates = useRef(initial.templates)
  const handleChange = useCallback(({ notifications }) => {
    templates.current = notifications
  }, [])

  return (
    <FormSheet
      title={t('remind.title')}
      size='md'
      onClose={onClose}
      onDone={() => {
        onClose()
        onSave({
          notification: templates.current.length > 0,
          notificationMetadata: { ...metadata, templates: templates.current },
        })
      }}
    >
      <NotificationTemplate
        dueDate={task.nextDueDate}
        value={initial}
        onChange={handleChange}
      />
    </FormSheet>
  )
}

export default RemindersSheet
