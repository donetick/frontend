import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import NotificationTemplate from '../../../../components/NotificationTemplate'
import FormSheet from './FormSheet'

const ON_DUE = { unit: 'm', value: 0 }

// Someone adding a reminder wants one, so the sheet opens with a reminder
// already in it: the ones saved as a default, or one for when it is due.
const startingValue = metadata => {
  if (metadata?.templates?.length) return metadata
  if (localStorage.getItem('defaultNotificationTemplate')) return undefined
  return { templates: [ON_DUE] }
}

const RemindersSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const metadata = task.notificationMetadata
  const [initial] = useState(() => startingValue(metadata))
  const templates = useRef(initial?.templates || [])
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
        minNotifications={0}
        value={initial}
        onChange={handleChange}
      />
    </FormSheet>
  )
}

export default RemindersSheet
