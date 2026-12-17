import { AutoAwesome, Close } from '@mui/icons-material'
import { Button, IconButton, Sheet, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssistant } from '../../../contexts/AssistantContext'

const OVERDUE_THRESHOLD = 3
const storageKey = (type, day) => `donetick.assistantNudge.${type}.${day}`

const isDismissed = (type, day) => {
  try {
    return localStorage.getItem(storageKey(type, day)) === '1'
  } catch {
    return false
  }
}

/**
 * A proactive, dismissible nudge to Ask Donetick. It makes no model calls: the
 * assistant only runs once the user taps the button.
 */
const AssistantNudge = ({ overdueCount }) => {
  const { t } = useTranslation()
  const { enabled, openAssistant, status } = useAssistant()
  const day = moment().format('YYYY-MM-DD')
  const [, setTick] = useState(0)

  if (!enabled || !status?.plus) return null

  // At most one nudge: the first that applies and was not dismissed today.
  const nudges = [
    overdueCount >= OVERDUE_THRESHOLD && {
      type: 'overdue',
      mode: 'catchup',
      text: t('assistant.nudge.overdue', { count: overdueCount }),
      action: t('assistant.nudge.overdueAction'),
    },
    moment().isoWeekday() === 1 && {
      type: 'review',
      mode: 'review',
      text: t('assistant.nudge.review'),
      action: t('assistant.nudge.reviewAction'),
    },
  ].filter(Boolean)
  // Dismissing one type hides only that type, so a lower-priority nudge may
  // still apply — but only the first remaining one is shown.
  const nudge = nudges.find(n => !isDismissed(n.type, day))
  if (!nudge) return null

  const dismiss = () => {
    try {
      localStorage.setItem(storageKey(nudge.type, day), '1')
    } catch {
      // Storage unavailable: hide for this session only.
    }
    setTick(n => n + 1)
  }

  return (
    <Sheet
      variant='soft'
      color='primary'
      sx={{
        alignItems: 'center',
        borderRadius: 'lg',
        display: 'flex',
        flexWrap: 'wrap',
        gap: 1,
        mb: 1.5,
        pl: 1.5,
        pr: 0.5,
        py: 0.75,
      }}
    >
      <AutoAwesome color='primary' fontSize='small' />
      <Typography level='body-sm' sx={{ flex: '1 1 12rem', minWidth: 0 }}>
        {nudge.text}
      </Typography>
      <Button
        size='sm'
        variant='soft'
        onClick={() => openAssistant({ mode: nudge.mode, autoSend: true })}
      >
        {nudge.action}
      </Button>
      <IconButton
        size='sm'
        variant='plain'
        color='neutral'
        aria-label={t('assistant.nudge.dismiss')}
        onClick={dismiss}
      >
        <Close fontSize='small' />
      </IconButton>
    </Sheet>
  )
}

AssistantNudge.propTypes = { overdueCount: PropTypes.number }

export default AssistantNudge
