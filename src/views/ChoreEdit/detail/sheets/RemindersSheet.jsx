import { Divider, Switch, Typography } from '@mui/joy'
import { useCallback, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import NotificationTemplate from '../../../../components/NotificationTemplate'
import { PAYWALL_REASON, usePaywall } from '../../../../contexts/PaywallContext'
import { getDefaultReminders } from '../../../../utils/ReminderDefaults'
import {
  hasAdaptiveReminder,
  reminderFields,
} from '../../../../utils/Reminders'
import ReminderDelivery from '../ReminderDelivery'
import { Row } from './FormParts'
import FormSheet from './FormSheet'

const RemindersSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { isPlanKnown, isPlus, showPaywall } = usePaywall()
  const labelId = useId()
  const hintId = useId()
  const adaptiveTask = task.frequencyType === 'adaptive'
  const [optedIn, setOptedIn] = useState(() => hasAdaptiveReminder(task))
  const adaptive = optedIn && (isPlus || !isPlanKnown)
  // An adaptive reminder can stand alone. The server omits empty templates.
  const [initial] = useState(() => {
    const fixed = task.notificationMetadata?.templates
    if (fixed?.length) return { templates: fixed }
    return { templates: adaptiveTask ? [] : getDefaultReminders() }
  })
  const [templates, setTemplates] = useState(initial.templates)
  const handleChange = useCallback(({ notifications }) => {
    setTemplates(notifications)
  }, [])

  return (
    <FormSheet
      title={t('remind.title')}
      size='md'
      onClose={onClose}
      onDone={() => {
        onClose()
        onSave(reminderFields(task, templates, adaptive))
      }}
    >
      {adaptiveTask && (
        <>
          <Row
            label={t('taskPage.reminders.adaptive')}
            labelId={labelId}
            hint={
              <span id={hintId}>{t('taskPage.reminders.adaptiveHint')}</span>
            }
          >
            <Switch
              checked={adaptive}
              onChange={event => {
                if (event.target.checked && !isPlus) {
                  showPaywall(PAYWALL_REASON.ADVANCED_REMINDERS)
                  return
                }
                setOptedIn(event.target.checked)
              }}
              slotProps={{
                input: {
                  'aria-labelledby': labelId,
                  'aria-describedby': hintId,
                  role: 'switch',
                },
              }}
              sx={{ minHeight: 44 }}
            />
          </Row>
          <Divider sx={{ my: 1.5 }} />
        </>
      )}
      <Typography level='body-sm' role='status' sx={{ mb: 1 }}>
        <ReminderDelivery
          adaptive={adaptive}
          assignedTo={task.assignedTo}
          templates={templates}
        />
      </Typography>
      <NotificationTemplate
        dueDate={task.nextDueDate}
        hasAdaptiveOption={adaptiveTask}
        value={initial}
        onChange={handleChange}
      />
    </FormSheet>
  )
}

export default RemindersSheet
