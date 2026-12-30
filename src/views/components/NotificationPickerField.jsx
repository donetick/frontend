import { Close, NotificationsNone } from '@mui/icons-material'
import { Box, Button, IconButton, Typography } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../components/common/ModalActions'
import NotificationTemplate from '../../components/NotificationTemplate'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import { hasReminders } from '../../utils/Reminders'
import { describeTaskReminders } from '../../utils/ReminderText'
import RemindersSheet from '../ChoreEdit/detail/sheets/RemindersSheet'

const getDisplayLabel = (templates, t) => {
  if (!templates || templates.length === 0) return t('remind.remind')
  const count = templates.length
  if (count === 1) {
    const n = templates[0]
    const numericValue = Number(n.value)
    if (numericValue === 0) return t('remind.onDueDate')
    const direction = numericValue < 0 ? 'before' : 'after'
    return t(`taskPage.reminders.offset.${direction}.${n.unit}`, {
      count: Math.abs(numericValue),
    })
  }
  return t('remind.reminder', { count })
}

const NotificationPickerField = ({
  assignedTo,
  dueDate,
  emptyDisplay = 'icon-text',
  frequencyType,
  onChange,
  onClear,
  size = 'sm',
  value,
}) => {
  const { t } = useTranslation('chores')
  const [isOpen, setIsOpen] = useState(false)
  const latestTemplatesRef = useRef(value?.templates || [])
  const { ResponsiveModal } = useResponsiveModal()

  useEffect(() => {
    if (isOpen) {
      latestTemplatesRef.current = value?.templates || []
    }
  }, [isOpen, value])

  const templates = value?.templates || []
  const adaptive = frequencyType === 'adaptive'
  const task = {
    assignedTo,
    frequencyType,
    nextDueDate: dueDate,
    notificationMetadata: value,
  }
  const hasNotifications = hasReminders(task)
  const shouldShowLabel = hasNotifications || emptyDisplay === 'icon-text'
  const displayLabel =
    adaptive && hasNotifications
      ? describeTaskReminders(task, t)
      : getDisplayLabel(templates, t)

  const handleSave = () => {
    onChange({ ...value, templates: latestTemplatesRef.current })
    setIsOpen(false)
  }

  const footer = (
    <ModalActions
      tertiary={
        hasNotifications
          ? {
              label: t('common:removeAll'),
              color: 'danger',
              onClick: () => {
                onClear?.()
                setIsOpen(false)
              },
            }
          : undefined
      }
      secondary={{
        label: t('choreView.cancel'),
        onClick: () => setIsOpen(false),
      }}
      primary={{ label: t('common:apply'), onClick: handleSave }}
    />
  )

  return (
    <>
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Button
          size={size}
          variant={hasNotifications ? 'soft' : 'outlined'}
          color='neutral'
          onClick={() => setIsOpen(true)}
          sx={{
            minHeight: 40,
            borderRadius: '128px',
            minWidth: 'min-content',
            px: shouldShowLabel ? 1.25 : 0.75,
            gap: shouldShowLabel ? 1 : 0,
            justifyContent: 'flex-start',
            whiteSpace: 'nowrap',
            transition: 'all 0.25s ease-in-out',
          }}
        >
          <NotificationsNone sx={{ fontSize: '20px' }} />
          <Typography
            level='body-sm'
            sx={{
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: shouldShowLabel ? 220 : 0,
              opacity: shouldShowLabel ? 1 : 0,
              transform: shouldShowLabel ? 'translateX(0)' : 'translateX(-4px)',
              transition:
                'max-width 0.25s ease-in-out, opacity 0.2s ease-in-out, transform 0.25s ease-in-out',
            }}
          >
            {displayLabel}
          </Typography>
        </Button>

        {hasNotifications && onClear && (
          <IconButton
            aria-label={t('remind.removeAria')}
            size='sm'
            variant='soft'
            color='danger'
            onClick={e => {
              e.stopPropagation()
              onClear?.()
            }}
            sx={{
              position: 'absolute',
              top: -18,
              right: -18,
              zIndex: 10,
              borderRadius: '50%',
              '&:hover': { bgcolor: 'danger.softBg' },
            }}
          >
            <Close sx={{ fontSize: '18px' }} />
          </IconButton>
        )}
      </Box>

      {adaptive ? (
        isOpen && (
          <RemindersSheet
            task={task}
            onClose={() => setIsOpen(false)}
            onSave={fields => onChange(fields.notificationMetadata)}
          />
        )
      ) : (
        <ResponsiveModal
          open={isOpen}
          onClose={() => setIsOpen(false)}
          title={t('remind.title')}
          footer={footer}
        >
          <NotificationTemplate
            value={value}
            dueDate={dueDate}
            onChange={({ notifications }) => {
              latestTemplatesRef.current = notifications
            }}
          />
        </ResponsiveModal>
      )}
    </>
  )
}

export default NotificationPickerField
