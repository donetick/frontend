import { AllInclusive, AutoMode, Webhook } from '@mui/icons-material'
import { Box, FormHelperText, Typography } from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../../components/common/ModalActions'
import { useLocalization } from '../../../../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../../../../contexts/PaywallContext'
import {
  fromRepeatForm,
  isSimpleFrequency,
  nextOccurrence,
  toRepeatForm,
  upcomingDates,
} from '../../../../utils/CustomRepeat'
import {
  getRepeatError,
  initialRepeatTime,
  isCustomFrequency,
  repeatFields,
} from '../../../../utils/TaskDraft'
import { DAYS } from '../../../../utils/WeekdayUtils'
import ThingTriggerSection from '../../ThingTriggerSection'
import {
  describeRepeat,
  describeSchedule,
  isEveryWeekday,
} from '../describeRepeat'
import { useThings } from '../useThings'
import ChoiceSheet from './ChoiceSheet'
import FormSheet from './FormSheet'
import RepeatForm from './RepeatForm'

const OTHER = ['adaptive', 'always', 'trigger']

const VIEW = Object.freeze({
  CUSTOM: 'custom',
  OTHER: 'other',
  PRESETS: 'presets',
  TRIGGER: 'trigger',
})

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Which row of the first list a task's repeat belongs to. */
const choiceOf = task => {
  const type = task.frequencyType
  if (!type || type === 'once' || type === 'no_repeat') return 'once'
  if (isSimpleFrequency(type)) return type
  if (isEveryWeekday(task)) return 'weekdays'
  if (isCustomFrequency(type)) return VIEW.CUSTOM
  return VIEW.OTHER
}

const plainRepeat = frequencyType => ({
  frequency: 1,
  frequencyMetadata: {},
  frequencyType,
  isRolling: false,
})

// Room for both lines, so the form below stays put when there is only one.
const summarySx = { color: 'text.secondary', display: 'block', minHeight: 48 }

/** The repeat in words with its next dates, or what is still missing. */
const RepeatSummary = ({ error, form, repeat, showError, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const formatDate = day =>
    new Intl.DateTimeFormat(language, {
      day: 'numeric',
      month: 'short',
      weekday: 'short',
      // Without a year, a date reads as the next one there is.
      ...(day.diff(moment(), 'months') >= 11 && { year: 'numeric' }),
    }).format(day.toDate())

  if (error) {
    return (
      <Box
        component='span'
        // Remounted so that it is read out when Done is refused.
        key={showError ? 'alert' : 'status'}
        role={showError ? 'alert' : 'status'}
        sx={{
          ...summarySx,
          color: showError ? 'danger.plainColor' : 'text.secondary',
        }}
      >
        {t(error)}
      </Box>
    )
  }
  const dates = () =>
    form.afterDone
      ? t('taskPage.repeat.form.doneToday', {
          date: formatDate(nextOccurrence(repeat, moment())),
        })
      : t('taskPage.repeat.form.next', {
          dates: upcomingDates(task, repeat, 2).map(formatDate).join(' · '),
        })
  return (
    <Box component='span' role='status' sx={summarySx}>
      <Box
        component='span'
        sx={{
          color: 'text.primary',
          display: 'block',
          fontSize: 'md',
          fontWeight: 'md',
        }}
      >
        {describeRepeat(repeat, t)}
      </Box>
      {/* Within a day, dates say nothing. */}
      {form.unit !== 'hours' && dates()}
    </Box>
  )
}

const CustomRepeat = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const [start] = useState(() => toRepeatForm(task, task.nextDueDate))
  const [form, setForm] = useState(start)
  const [showError, setShowError] = useState(false)

  const repeat = fromRepeatForm(form, {
    // The time of day is the due date's, set from When.
    time: initialRepeatTime(task),
    timezone: timezone(),
  })
  const error = getRepeatError(repeat)
  const isUnchanged =
    (isSimpleFrequency(task.frequencyType) ||
      isCustomFrequency(task.frequencyType)) &&
    JSON.stringify(form) === JSON.stringify(start)

  return (
    <FormSheet
      title={t('taskPage.repeat.customTitle')}
      description={
        <RepeatSummary
          error={error}
          form={form}
          repeat={repeat}
          showError={showError}
          task={task}
        />
      }
      onBack={onBack}
      onClose={onClose}
      onDone={() => {
        if (error) {
          setShowError(true)
          return
        }
        onClose()
        if (!isUnchanged) onSave(repeatFields(task, repeat))
      }}
    >
      <RepeatForm form={form} onChange={setForm} />
    </FormSheet>
  )
}

const ThingTrigger = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { data: things, isError: thingsFailed } = useThings()
  const [thingChore, setThingChore] = useState(task.thingChore || null)
  const [valid, setValid] = useState(false)
  const [showError, setShowError] = useState(false)

  return (
    <FormSheet
      title={t('taskPage.repeat.options.trigger')}
      size='md'
      onBack={onBack}
      onClose={onClose}
      onDone={() => {
        if (!valid) {
          setShowError(true)
          return
        }
        onClose()
        onSave(repeatFields(task, { ...plainRepeat('trigger'), thingChore }))
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {things && (
          <ThingTriggerSection
            selected={thingChore}
            things={things}
            onTriggerUpdate={({ condition, thing, triggerState }) =>
              setThingChore({ condition, thingId: thing.id, triggerState })
            }
            onValidate={setValid}
          />
        )}
        {thingsFailed && (
          <Typography level='body-sm' color='danger'>
            {t('taskEditor.unableToLoadThingsReloadToTry')}
          </Typography>
        )}
        {showError && !valid && (
          <FormHelperText
            role='alert'
            sx={{ color: 'danger.plainColor', m: 0 }}
          >
            {t('taskEditor.chooseThingCondition')}
          </FormHelperText>
        )}
      </Box>
    </FormSheet>
  )
}

/**
 * How a task repeats. The usual ones are a single tap, worded from the due
 * date ("Every week on Monday"). Custom patterns and the kinds without a fixed
 * schedule are one step further in.
 */
const RepeatSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const { isPlus, showPaywall } = usePaywall()
  const current = choiceOf(task)
  const [view, setView] = useState(VIEW.PRESETS)

  if (view === VIEW.CUSTOM) {
    return (
      <CustomRepeat
        task={task}
        onBack={() => setView(VIEW.PRESETS)}
        onClose={onClose}
        onSave={onSave}
      />
    )
  }
  if (view === VIEW.TRIGGER) {
    return (
      <ThingTrigger
        task={task}
        onBack={() => setView(VIEW.OTHER)}
        onClose={onClose}
        onSave={onSave}
      />
    )
  }
  if (view === VIEW.OTHER) {
    const icons = {
      adaptive: <AutoMode />,
      always: <AllInclusive />,
      trigger: <Webhook />,
    }
    return (
      <ChoiceSheet
        title={t('taskPage.repeat.other')}
        value={task.frequencyType}
        footer={
          <ModalActions
            tertiary={{
              label: t('common:back'),
              onClick: () => setView(VIEW.PRESETS),
            }}
          />
        }
        onClose={onClose}
        onSelect={type => onSave(repeatFields(task, plainRepeat(type)))}
        options={OTHER.map(type => ({
          description:
            type === 'trigger' ? undefined : t(`taskPage.repeat.hints.${type}`),
          icon: icons[type],
          label: t(`taskPage.repeat.options.${type}`),
          // A Thing has to be chosen first.
          ...(type === 'trigger' && {
            onClick: () => {
              if (!isPlus && task.frequencyType !== 'trigger') {
                showPaywall(PAYWALL_REASON.THING_TRIGGERS)
                return
              }
              setView(VIEW.TRIGGER)
            },
            selected: task.frequencyType === 'trigger',
          }),
          value: type,
        }))}
      />
    )
  }

  // The usual repeats are worded from the day it is due.
  const anchor = task.nextDueDate ? moment(task.nextDueDate) : moment()
  const presets = {
    daily: () => plainRepeat('daily'),
    monthly: () => plainRepeat('monthly'),
    once: () => plainRepeat('once'),
    weekdays: () => ({
      ...plainRepeat('days_of_the_week'),
      frequencyMetadata: {
        days: DAYS.slice(0, 5),
        occurrences: [],
        time: initialRepeatTime(task),
        timezone: timezone(),
        weekPattern: 'every_week',
      },
    }),
    weekly: () => plainRepeat('weekly'),
    yearly: () => plainRepeat('yearly'),
  }
  const labels = {
    daily: t('taskPage.repeat.options.daily'),
    monthly: t('taskPage.repeat.presets.monthly', {
      day: anchor.format('Do'),
    }),
    once: t('taskPage.repeat.options.once'),
    weekdays: t('taskPage.repeat.options.weekdays'),
    weekly: t('taskPage.repeat.presets.weekly', {
      day: anchor.format('dddd'),
    }),
    yearly: t('taskPage.repeat.presets.yearly', {
      date: new Intl.DateTimeFormat(language, {
        day: 'numeric',
        month: 'long',
      }).format(anchor.toDate()),
    }),
  }
  const rolling = task.isRolling ? t('taskPage.repeat.afterDone') : undefined

  return (
    <ChoiceSheet
      title={t('taskPage.repeat.title')}
      value={current}
      onClose={onClose}
      onSelect={choice =>
        onSave(
          repeatFields(task, {
            ...presets[choice](),
            // Counting from when it was done isn't up to the pattern.
            isRolling: task.isRolling,
          }),
        )
      }
      options={[
        ...['once', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'].map(
          choice => ({
            description: choice === current ? rolling : undefined,
            label: labels[choice],
            value: choice,
          }),
        ),
        {
          description:
            current === VIEW.CUSTOM ? describeRepeat(task, t) : undefined,
          label: t('taskPage.repeat.customOption'),
          onClick: () => setView(VIEW.CUSTOM),
          selected: current === VIEW.CUSTOM,
          value: VIEW.CUSTOM,
        },
        {
          description:
            current === VIEW.OTHER ? describeSchedule(task, t) : undefined,
          label: t('taskPage.repeat.other'),
          onClick: () => setView(VIEW.OTHER),
          selected: current === VIEW.OTHER,
          value: VIEW.OTHER,
        },
      ]}
    />
  )
}

export default RepeatSheet
