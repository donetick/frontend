import {
  DateRange,
  EventBusy,
  ExpandMore,
  NextWeek,
  Repeat,
  Schedule,
  Today,
  WbSunny,
  Weekend,
} from '@mui/icons-material'
import {
  Box,
  Divider,
  Input,
  List,
  ListItemButton,
  ListItemContent,
  ListItemDecorator,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MOTION } from '../../../../constants/motion'
import { useLocalization } from '../../../../contexts/LocalizationContext'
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
import { describeBounds } from '../describeBounds'
import { describeSchedule } from '../describeRepeat'
import { useTriggerText } from '../describeTrigger'
import { ChoiceList } from './ChoiceSheet'
import { Reveal, Row, SheetSummary } from './FormParts'
import FormSheet from './FormSheet'
import Pills from './Pills'
import RepeatBoundsSheet from './RepeatBoundsSheet'
import RepeatSheet from './RepeatSheet'

const NO_DATE = 'none'
const NO_TIME = ''
const QUICK_TIMES = ['09:00', '12:00', '15:00', '18:00', '22:00']

const QUICK_DATES = [
  { icon: <Today />, key: 'today', label: 'duePicker.today' },
  { icon: <WbSunny />, key: 'tomorrow', label: 'duePicker.tomorrow' },
  { icon: <Weekend />, key: 'weekend', label: 'duePicker.weekend' },
  { icon: <NextWeek />, key: 'next-week', label: 'duePicker.nextWeek' },
]

const getQuickDates = t => {
  const seen = new Set()
  return QUICK_DATES.map(({ icon, key, label }) => {
    const date = moment(getQuickScheduleDate(key))
    // On a Sunday, next Monday is already there as tomorrow.
    if (key === 'next-week' && seen.has(dayKey(date))) date.add(7, 'days')
    const value = dayKey(date)
    const isRepeated = seen.has(value)
    seen.add(value)
    return !isRepeated && { icon, label: t(label), value }
  }).filter(Boolean)
}

/** The time, out of the way until asked for. Most tasks don't have one. */
const TimeField = ({ hasDay, onChange, value }) => {
  const { t } = useTranslation('chores')
  const { fmt } = useLocalization()
  const labelId = useId()
  const editorId = useId()
  const editorRef = useRef(null)
  const [open, setOpen] = useState(false)
  const formatTime = time => fmt.time(moment(time, 'HH:mm'))
  // A time on its own is for today, but none on its own is nothing.
  const pick = time => {
    if (time || hasDay) onChange(time)
  }

  // It unfolds below the end of the sheet.
  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(
      () => editorRef.current?.scrollIntoView({ block: 'nearest' }),
      MOTION.modal,
    )
    return () => clearTimeout(timer)
  }, [open])

  return (
    <Box>
      <List
        component='div'
        sx={{ '--ListItem-radius': '8px', px: { xs: 1, sm: 2 }, py: 0 }}
      >
        <ListItemButton
          aria-controls={editorId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          sx={{ minHeight: 48 }}
        >
          <ListItemDecorator>
            <Schedule />
          </ListItemDecorator>
          <ListItemContent id={labelId}>
            {t('taskPage.when.time')}
          </ListItemContent>
          <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
            {value ? formatTime(value) : t('taskPage.when.noTime')}
          </Typography>
          <ExpandMore
            sx={{
              color: 'text.tertiary',
              transform: open ? 'rotate(180deg)' : 'none',
              transition: `transform ${MOTION.popup}ms ${MOTION.easeOut}`,
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
          />
        </ListItemButton>
      </List>
      <Box id={editorId} ref={editorRef}>
        <Reveal open={open}>
          <Box sx={{ pb: 1.5, pt: 0.5, px: { xs: 2, sm: 3 } }}>
            <Pills
              aria-label={t('taskPage.when.time')}
              value={value}
              options={[
                { label: t('taskPage.when.noTime'), value: NO_TIME },
                ...QUICK_TIMES.map(time => ({
                  label: formatTime(time),
                  value: time,
                })),
              ]}
              onChange={pick}
            />
            <Row
              label={t('taskPage.when.otherTime')}
              labelId={`${labelId}-other`}
            >
              <Input
                type='time'
                value={value}
                variant='soft'
                onChange={({ target }) => pick(target.value)}
                slotProps={{
                  input: {
                    'aria-labelledby': `${labelId}-other`,
                    style: { fontFamily: 'inherit' },
                  },
                }}
                sx={{ borderRadius: 'md', boxShadow: 'none', minHeight: 44 }}
              />
            </Row>
          </Box>
        </Reveal>
      </Box>
    </Box>
  )
}

/**
 * When a task is due and how it repeats. Every choice is held here, in any
 * order, and the header says what they come to. Done saves them together;
 * closing the sheet any other way drops them.
 */
const WhenSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { language, timeFormat } = useLocalization()
  const [changes, setChanges] = useState({})
  const [boundsOpen, setBoundsOpen] = useState(false)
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

  const triggerText = useTriggerText(draft)
  const schedule = describeSchedule(draft, t)

  const due = day && moment(draft.nextDueDate)
  const dayFormat = due?.isSame(moment(), 'year')
    ? 'ddd D MMM'
    : 'ddd D MMM YYYY'
  const summary = due
    ? due.format(time ? `${dayFormat}, ${timeFormat}` : dayFormat)
    : isScheduled
      ? t('choreView.noDueDate')
      : triggerText || schedule

  const pick = option =>
    change(
      option === NO_DATE ? dueChanges(null, NO_TIME) : dueChanges(option, time),
    )

  return (
    <>
      <FormSheet
        title={t('taskPage.when.title')}
        contentSx={{ pb: 1, px: 0 }}
        description={<SheetSummary>{summary}</SheetSummary>}
        onClose={onClose}
        onDone={() => {
          onClose()
          if (Object.keys(changes).length > 0) onSave(changes)
        }}
      >
        <Box sx={{ pb: 1, px: { xs: 2, sm: 3 } }}>
          <Pills
            aria-label={t('taskPage.when.title')}
            options={[
              ...getQuickDates(t),
              // A repeating task needs a date to repeat from.
              !isRepeating && {
                icon: <EventBusy />,
                label: t('taskPage.when.noDate'),
                value: NO_DATE,
              },
            ].filter(Boolean)}
            value={day ?? (isScheduled ? NO_DATE : undefined)}
            onChange={pick}
          />
          <Box sx={{ mt: 1 }}>
            <DueCalendar value={day} onChange={setDay} />
          </Box>
        </Box>

        <Divider sx={{ mb: 0.5, mx: { xs: 2, sm: 3 } }} />

        {isScheduled && (
          <TimeField hasDay={Boolean(day)} value={time} onChange={setTime} />
        )}
        <ChoiceList
          options={[
            {
              detail: schedule,
              icon: <Repeat />,
              key: 'repeat',
              label: t('taskPage.repeat.title'),
              onClick: () => setRepeatOpen(true),
            },
            isRepeating && {
              detail:
                describeBounds(draft, t, language) || t('taskPage.bounds.none'),
              icon: <DateRange />,
              key: 'bounds',
              label: t('taskPage.bounds.title'),
              onClick: () => setBoundsOpen(true),
            },
          ].filter(Boolean)}
          sx={{ px: { xs: 1, sm: 2 }, py: 0 }}
        />
      </FormSheet>

      {repeatOpen && (
        <RepeatSheet
          showBounds={false}
          task={draft}
          onClose={() => setRepeatOpen(false)}
          onSave={change}
        />
      )}
      {boundsOpen && (
        <RepeatBoundsSheet
          task={draft}
          onBack={() => setBoundsOpen(false)}
          onClose={() => setBoundsOpen(false)}
          onSave={change}
        />
      )}
    </>
  )
}

export default WhenSheet
