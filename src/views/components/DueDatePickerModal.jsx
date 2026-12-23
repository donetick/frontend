import {
  Bedtime,
  EventNote,
  LightMode,
  NextWeek,
  NightsStay,
  Today,
  WbSunny,
  WbTwilight,
  Weekend,
} from '@mui/icons-material'
import {
  Box,
  Button,
  Checkbox,
  Input,
  List,
  ListItem,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../components/common/ModalActions'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import DueCalendar from './DueCalendar'

// 23:59(:59) is the app-wide "no specific time" stamp — the same one
// ChoreEdit, AddTaskModal, and the bulk reschedule handler write. Keep this in
// sync with END_OF_DAY in useChoreActions.js and the check in
// ChoreCardHelpers.getDueDateChipText.
const END_OF_DAY_TIME = '23:59'

// Split a date-ish value (ISO string / Date) into the parts this picker edits.
export const splitDueDate = value => {
  if (!value) {
    return { dueDateOnly: null, dueTime: null, useCustomTime: false }
  }
  const m = moment(value)
  if (!m.isValid()) {
    return { dueDateOnly: null, dueTime: null, useCustomTime: false }
  }
  const time = m.format('HH:mm')
  return {
    dueDateOnly: m.format('YYYY-MM-DD'),
    dueTime: time,
    useCustomTime: time !== END_OF_DAY_TIME,
  }
}

// Inverse of splitDueDate — returns a Date, or null when there is no due date.
export const combineDueDate = ({ dueDateOnly, dueTime, useCustomTime }) => {
  if (!dueDateOnly) return null
  if (useCustomTime && dueTime) {
    return moment(`${dueDateOnly} ${dueTime}`, 'YYYY-MM-DD HH:mm').toDate()
  }
  return moment(`${dueDateOnly} 23:59:59`, 'YYYY-MM-DD HH:mm:ss').toDate()
}

export const getQuickScheduleDate = option => {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  switch (option) {
    case 'today':
      return today
    case 'tomorrow': {
      const tomorrow = new Date(today)
      tomorrow.setDate(today.getDate() + 1)
      return tomorrow
    }
    case 'weekend': {
      const weekend = new Date(today)
      const daysUntilSaturday = (6 - today.getDay() + 7) % 7 || 7
      weekend.setDate(today.getDate() + daysUntilSaturday)
      return weekend
    }
    case 'next-week': {
      const nextWeek = new Date(today)
      const daysUntilMonday = (1 - today.getDay() + 7) % 7 || 7
      nextWeek.setDate(today.getDate() + daysUntilMonday)
      return nextWeek
    }
    case 'next-month': {
      const nextMonth = new Date(today)
      nextMonth.setMonth(today.getMonth() + 1)
      return nextMonth
    }
    default:
      return today
  }
}

const toDateKey = date => moment(date).format('YYYY-MM-DD')

/**
 * The shared due-date picker UI (quick dates, quick times, calendar, custom
 * time). Used both by DueDatePickerField and by anything that needs to
 * reschedule a task — task cards, swipe actions, action menus.
 */
const DueDatePickerModal = ({
  applyLabel,
  dueDateOnly,
  dueTime,
  onApply,
  onClose,
  onRemove,
  open,
  title,
  useCustomTime,
}) => {
  const { t } = useTranslation('chores')
  const { ResponsiveModal } = useResponsiveModal()

  // Local buffered state — only committed on Apply
  const [localDueDateOnly, setLocalDueDateOnly] = useState(dueDateOnly)
  const [localDueTime, setLocalDueTime] = useState(dueTime)
  const [localUseCustomTime, setLocalUseCustomTime] = useState(useCustomTime)

  // Sync local state from props whenever the modal opens
  useEffect(() => {
    if (open) {
      setLocalDueDateOnly(dueDateOnly)
      setLocalDueTime(dueTime)
      setLocalUseCustomTime(useCustomTime)
    }
  }, [open, dueDateOnly, dueTime, useCustomTime])

  const pillListSx = {
    '--List-gap': '8px',
    '--ListItem-radius': '20px',
  }

  const handleQuickSchedule = option => {
    setLocalDueDateOnly(toDateKey(getQuickScheduleDate(option)))
  }

  const handleQuickTime = timeStr => {
    // Tap the active chip again to deselect it
    if (localUseCustomTime && localDueTime === timeStr) {
      setLocalUseCustomTime(false)
      setLocalDueTime(null)
      return
    }
    if (!localDueDateOnly) {
      setLocalDueDateOnly(toDateKey(new Date()))
    }
    setLocalUseCustomTime(true)
    setLocalDueTime(timeStr)
  }

  const handleLocalTimeInputChange = e => {
    setLocalUseCustomTime(true)
    setLocalDueTime(e.target.value)
  }

  const handleSave = () => {
    onApply?.({
      dueDateOnly: localDueDateOnly || null,
      dueTime: localUseCustomTime ? localDueTime || null : null,
      useCustomTime: Boolean(localUseCustomTime && localDueTime),
    })
  }

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={title ?? t('duePicker.title')}
      fullWidth={false}
      footer={
        <ModalActions
          tertiary={
            onRemove && dueDateOnly
              ? {
                  label: t('duePicker.remove'),
                  color: 'danger',
                  onClick: onRemove,
                }
              : undefined
          }
          secondary={{ label: t('common:cancel'), onClick: onClose }}
          primary={{
            label: applyLabel ?? t('duePicker.apply'),
            onClick: handleSave,
          }}
        />
      }
    >
      <Box sx={{ fontFamily: 'var(--joy-fontFamily-body)', maxWidth: 360 }}>
        {/* Date shortcuts */}
        <Typography
          level='body-xs'
          sx={{
            mb: 0.75,
            color: 'text.tertiary',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {t('duePicker.quickDate')}
        </Typography>
        <List orientation='horizontal' wrap sx={{ ...pillListSx, mb: 1.5 }}>
          {[
            {
              key: 'today',
              label: t('duePicker.today'),
              icon: <Today sx={{ fontSize: 14 }} />,
            },
            {
              key: 'tomorrow',
              label: t('duePicker.tomorrow'),
              icon: <WbSunny sx={{ fontSize: 14 }} />,
            },
            {
              key: 'weekend',
              label: t('duePicker.weekend'),
              icon: <Weekend sx={{ fontSize: 14 }} />,
            },
            {
              key: 'next-week',
              label: t('duePicker.nextWeek'),
              icon: <NextWeek sx={{ fontSize: 14 }} />,
            },
            {
              key: 'next-month',
              label: t('duePicker.nextMonth'),
              icon: <EventNote sx={{ fontSize: 14 }} />,
            },
          ].map(opt => {
            const dateStr = toDateKey(getQuickScheduleDate(opt.key))
            return (
              <ListItem key={opt.key}>
                <Checkbox
                  checked={localDueDateOnly === dateStr}
                  onClick={() => handleQuickSchedule(opt.key)}
                  overlay
                  disableIcon
                  variant='soft'
                  label={
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                      }}
                    >
                      {opt.icon}
                      {opt.label}
                    </Box>
                  }
                />
              </ListItem>
            )
          })}
        </List>

        {/* Time shortcuts */}
        <Typography
          level='body-xs'
          sx={{
            mb: 0.75,
            color: 'text.tertiary',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {t('duePicker.quickTime')}
        </Typography>
        <List orientation='horizontal' wrap sx={{ ...pillListSx, mb: 1.5 }}>
          {[
            {
              time: '09:00',
              label: t('duePicker.morning'),
              icon: <LightMode sx={{ fontSize: 14 }} />,
            },
            {
              time: '12:00',
              label: t('duePicker.noon'),
              icon: <WbSunny sx={{ fontSize: 14 }} />,
            },
            {
              time: '15:00',
              label: t('duePicker.afternoon'),
              icon: <WbTwilight sx={{ fontSize: 14 }} />,
            },
            {
              time: '18:00',
              label: t('duePicker.evening'),
              icon: <NightsStay sx={{ fontSize: 14 }} />,
            },
            {
              time: '22:00',
              label: t('duePicker.night'),
              icon: <Bedtime sx={{ fontSize: 14 }} />,
            },
          ].map(opt => (
            <ListItem key={opt.time}>
              <Checkbox
                checked={localUseCustomTime && localDueTime === opt.time}
                onClick={() => handleQuickTime(opt.time)}
                overlay
                disableIcon
                variant='soft'
                label={
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    {opt.icon}
                    {opt.label}
                  </Box>
                }
              />
            </ListItem>
          ))}
        </List>

        <Box sx={{ mb: 1.5 }}>
          <DueCalendar
            value={localDueDateOnly}
            onChange={setLocalDueDateOnly}
          />
        </Box>
        <Typography
          level='body-xs'
          sx={{
            mb: 0.5,
            mt: 0.5,
            color: 'text.tertiary',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {t('duePicker.customTime')}
        </Typography>
        <Input
          type='time'
          size='sm'
          value={localUseCustomTime ? localDueTime || '' : ''}
          disabled={!localDueDateOnly}
          onChange={handleLocalTimeInputChange}
          sx={{ maxWidth: 200, mb: 1 }}
          slotProps={{ input: { style: { fontFamily: 'inherit' } } }}
        />
        <Box sx={{ display: 'flex', gap: 0.75, mb: 0.5 }}>
          <Button
            size='sm'
            variant={!localUseCustomTime ? 'soft' : 'plain'}
            color='neutral'
            disabled={!localDueDateOnly}
            onClick={() => setLocalUseCustomTime(false)}
          >
            {t('duePicker.anytime')}
          </Button>
          <Button
            size='sm'
            variant={localUseCustomTime ? 'soft' : 'plain'}
            color='neutral'
            disabled={!localDueDateOnly}
            onClick={() => setLocalUseCustomTime(true)}
          >
            {t('duePicker.specificTime')}
          </Button>
        </Box>
      </Box>
    </ResponsiveModal>
  )
}

export default DueDatePickerModal
