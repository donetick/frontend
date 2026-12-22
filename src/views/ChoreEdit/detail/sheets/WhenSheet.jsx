import {
  CalendarMonth,
  EventBusy,
  NextWeek,
  Repeat,
  Schedule,
  Today,
  WbSunny,
  Weekend,
} from '@mui/icons-material'
import { Box, Divider, Input, Typography } from '@mui/joy'
import moment from 'moment'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import AppModal from '../../../../components/common/AppModal'
import ModalActions from '../../../../components/common/ModalActions'
import { useLocalization } from '../../../../contexts/LocalizationContext'
import { useResponsiveQuery } from '../../../../hooks/useResponsiveQuery'
import { getTaskKind, TASK_KIND } from '../../../../utils/TaskDetail'
import {
  dueDateFields,
  repeatFields,
  rescheduleFields,
} from '../../../../utils/TaskDraft'
import { dayKey } from '../../../Chores/components/calendarUtils'
import DueCalendar from '../../../components/DueCalendar'
import {
  combineDueDate,
  getQuickScheduleDate,
  splitDueDate,
} from '../../../components/DueDatePickerModal'
import { describeSchedule } from '../describeRepeat'
import { ChoiceList } from './ChoiceSheet'
import Pills from './Pills'
import RepeatSheet from './RepeatSheet'

// Too short for the options as rows with everything else still in view.
const SHORT_SCREEN = '(max-height: 799px)'
const NO_DATE = 'none'
const NO_TIME = ''
const QUICK_TIMES = ['09:00', '12:00', '15:00', '18:00', '22:00']

const QUICK_DATES = [
  { icon: <Today />, key: 'today', label: 'duePicker.today' },
  { icon: <WbSunny />, key: 'tomorrow', label: 'duePicker.tomorrow' },
  {
    chipLabel: 'duePicker.weekend',
    icon: <Weekend />,
    key: 'weekend',
    label: 'taskPage.when.weekend',
  },
  { icon: <NextWeek />, key: 'next-week', label: 'duePicker.nextWeek' },
]

const getQuickDates = t => {
  const seen = new Set()
  return QUICK_DATES.map(({ chipLabel, icon, key, label }) => {
    const date = moment(getQuickScheduleDate(key))
    const isNextWeek = key === 'next-week'
    // On a Sunday, next Monday is already there as tomorrow.
    if (isNextWeek && seen.has(dayKey(date))) date.add(7, 'days')
    const value = dayKey(date)
    const isRepeated = seen.has(value)
    seen.add(value)
    return (
      !isRepeated && {
        detail: date.format(isNextWeek ? 'ddd D MMM' : 'ddd'),
        icon,
        key,
        chipLabel: t(chipLabel ?? label),
        label: t(label),
        value,
      }
    )
  }).filter(Boolean)
}

/**
 * The day, typed. Half-typed dates stay in the field: a year passes through
 * 0002 on its way to 2027, and the calendar shouldn't follow it there.
 */
const DateField = ({ onChange, value }) => {
  const { t } = useTranslation('chores')
  const id = useId()
  const [text, setText] = useState(value ?? '')
  const [shownValue, setShownValue] = useState(value)
  if (shownValue !== value) {
    setShownValue(value)
    setText(value ?? '')
  }
  return (
    <Box
      sx={{ alignItems: 'center', display: 'flex', gap: 2.5, minHeight: 48 }}
    >
      <CalendarMonth sx={{ color: 'text.icon', fontSize: 20, ml: 0.75 }} />
      <Typography component='label' htmlFor={id} sx={{ flex: 1 }}>
        {t('addTask.date')}
      </Typography>
      <Input
        type='date'
        value={text}
        onBlur={() => setText(value ?? '')}
        onChange={({ target }) => {
          setText(target.value)
          if (target.value >= '1900') onChange(target.value)
        }}
        slotProps={{
          input: { id, max: '9999-12-31', style: { fontFamily: 'inherit' } },
        }}
      />
    </Box>
  )
}

/**
 * When a task is due and how it repeats. The options at the top save and close
 * in one tap. Everything else is held here, in any order, until one of them or
 * Done saves it all together; closing the sheet any other way drops it.
 */
const WhenSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation(['chores', 'common'])
  const { fmt } = useLocalization()
  const timeId = useId()
  const isShort = useResponsiveQuery(SHORT_SCREEN)
  const [changes, setChanges] = useState({})
  const [editingTime, setEditingTime] = useState(false)
  const [repeatOpen, setRepeatOpen] = useState(false)

  const draft = { ...task, ...changes }
  const kind = getTaskKind(draft)
  const isRepeating = kind === TASK_KIND.REPEATING
  const isScheduled = isRepeating || kind === TASK_KIND.ONCE
  const {
    dueDateOnly: day,
    dueTime,
    useCustomTime,
  } = splitDueDate(draft.nextDueDate)
  const time = useCustomTime ? dueTime : NO_TIME

  const change = fields => setChanges(current => ({ ...current, ...fields }))
  // Only the time control sets the time a custom repeat comes back at.
  const dueChanges = (nextDay, nextTime, fieldsFor = rescheduleFields) => {
    // A date means it is no longer done at any time, or set off by a Thing.
    const once = isScheduled
      ? {}
      : repeatFields(draft, { frequencyType: 'once' })
    const date = combineDueDate({
      dueDateOnly: nextDay,
      dueTime: nextTime,
      useCustomTime: Boolean(nextTime),
    })
    return { ...once, ...fieldsFor({ ...draft, ...once }, date) }
  }
  const setDay = nextDay => change(dueChanges(nextDay, time))
  const setTime = nextTime =>
    change(dueChanges(day || dayKey(moment()), nextTime, dueDateFields))

  const formatTime = value => fmt.time(moment(value, 'HH:mm'))
  const save = (fields = {}) => {
    const all = { ...changes, ...fields }
    onClose()
    if (Object.keys(all).length > 0) onSave(all)
  }

  const selected = day ?? (isScheduled ? NO_DATE : undefined)
  const quickOptions = [
    ...getQuickDates(t),
    // A repeating task needs a date to repeat from.
    !isRepeating && {
      icon: <EventBusy />,
      label: t('taskPage.when.noDate'),
      value: NO_DATE,
    },
  ].filter(Boolean)
  const pick = option => {
    if (option === selected) save()
    else if (option === NO_DATE) save(dueChanges(null, NO_TIME))
    else save(dueChanges(option, time))
  }

  return (
    <>
      <AppModal
        open
        onClose={onClose}
        title={t('taskPage.when.title')}
        mobilePresentation='sheet'
        showHandle
        size='sm'
        contentSx={{ pb: 1, px: 0 }}
        footer={
          <ModalActions
            secondary={{ label: t('common:cancel'), onClick: onClose }}
            primary={{ label: t('common:done'), onClick: () => save() }}
          />
        }
      >
        {isShort ? (
          <Box sx={{ px: 2 }}>
            <Pills
              aria-label={t('taskPage.when.title')}
              options={quickOptions.map(option => ({
                ...option,
                label: option.chipLabel ?? option.label,
              }))}
              size='sm'
              value={selected}
              onChange={pick}
            />
          </Box>
        ) : (
          <ChoiceList options={quickOptions} value={selected} onSelect={pick} />
        )}

        <Box sx={{ px: 2, py: 1 }}>
          <DateField value={day} onChange={setDay} />
          <DueCalendar value={day} onChange={setDay} />
        </Box>

        <Divider sx={{ mx: 2, my: 0.5 }} />

        {editingTime && isScheduled && (
          <Box sx={{ px: 2, py: 1 }}>
            <Typography level='title-sm' id={timeId} sx={{ mb: 1 }}>
              {t('taskPage.when.time')}
            </Typography>
            <Pills
              aria-label={t('taskPage.when.time')}
              value={time}
              options={[
                { label: t('taskPage.when.noTime'), value: NO_TIME },
                ...QUICK_TIMES.map(value => ({
                  label: formatTime(value),
                  value,
                })),
              ]}
              // A time on its own is for today.
              onChange={picked => {
                if (picked || day) setTime(picked)
              }}
            />
            <Input
              type='time'
              value={time}
              onChange={({ target }) => {
                if (target.value || day) setTime(target.value)
              }}
              slotProps={{
                input: {
                  'aria-labelledby': timeId,
                  style: { fontFamily: 'inherit' },
                },
              }}
              sx={{ maxWidth: 160, mt: 1.5 }}
            />
          </Box>
        )}

        <ChoiceList
          options={[
            !editingTime &&
              isScheduled && {
                detail: time ? formatTime(time) : t('taskPage.when.noTime'),
                icon: <Schedule />,
                key: 'time',
                label: t('taskPage.when.time'),
                onClick: () => setEditingTime(true),
              },
            {
              detail: describeSchedule(draft, t),
              icon: <Repeat />,
              key: 'repeat',
              label: t('taskPage.repeat.title'),
              onClick: () => setRepeatOpen(true),
            },
          ].filter(Boolean)}
          sx={{ py: 0 }}
        />
      </AppModal>

      {repeatOpen && (
        <RepeatSheet
          task={draft}
          onClose={() => setRepeatOpen(false)}
          onSave={change}
        />
      )}
    </>
  )
}

export default WhenSheet
