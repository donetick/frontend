import {
  AllInclusive,
  ArrowForward,
  AutoMode,
  Webhook,
} from '@mui/icons-material'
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
  lateExample,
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
import DateTile from './DateTile'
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

// Sizes in px as text: a plain 1 means 100% here.
const visuallyHidden = {
  clipPath: 'inset(50%)',
  height: '1px',
  overflow: 'hidden',
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
}

const formatDate = (date, language) =>
  new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  }).format(date.toDate())

/** The repeat in words with its next dates, or what is still missing. */
const RepeatSummary = ({ error, form, repeat, showError, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  // Only the first date is known when the others wait for it to be done.
  const dates =
    // Within a day, dates say nothing.
    error || form.unit === 'hours'
      ? []
      : upcomingDates(task, repeat, form.afterDone ? 1 : 4)
  const isAlert = Boolean(error) && showError

  return (
    <Box
      component='span'
      // Remounted so that it is read out when Done is refused.
      key={isAlert ? 'alert' : 'status'}
      role={isAlert ? 'alert' : 'status'}
      sx={{
        color: 'text.secondary',
        display: 'block',
        // Keeps the form in place while its last day is being swapped.
        minHeight: form.unit === 'hours' ? undefined : 97,
      }}
    >
      <Box
        component='span'
        sx={{
          color: isAlert
            ? 'danger.plainColor'
            : error
              ? 'text.secondary'
              : 'text.primary',
          display: 'block',
          fontSize: 'md',
          fontWeight: 'md',
        }}
      >
        {error ? t(error) : describeRepeat(repeat, t)}
      </Box>
      {dates.length > 0 && (
        <Box
          component='span'
          sx={{ alignItems: 'center', display: 'flex', gap: 1, mt: 1 }}
        >
          <Box component='span' sx={visuallyHidden}>
            {t('taskPage.repeat.form.next', {
              dates: dates.map(date => formatDate(date, language)).join(', '),
            })}
          </Box>
          <Box
            component='span'
            aria-hidden
            sx={{ display: 'flex', flexShrink: 0, gap: 1 }}
          >
            {dates.map(date => (
              <DateTile key={date.valueOf()} date={date} />
            ))}
          </Box>
          {form.afterDone && t('taskPage.repeat.form.restDepend')}
        </Box>
      )}
    </Box>
  )
}

/** What the "Next date" choice means, played out for a task done late. */
const LateExample = ({ anchor, form, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const { done, due, missed, next } = lateExample(task, form, anchor)
  const way = form.afterDone ? 'done' : form.skipMissed ? 'skip' : 'schedule'
  const steps = [
    { date: due, name: 'due' },
    { date: done, name: 'done' },
    { date: next, name: 'next' },
  ]
  return (
    <Box sx={{ pt: 0.5 }}>
      <Typography level='body-sm' sx={{ color: 'text.secondary', mb: 1 }}>
        {t('taskPage.repeat.form.late.title')}
      </Typography>
      <Box
        component='ol'
        sx={{ alignItems: 'flex-end', display: 'flex', gap: 1, m: 0, p: 0 }}
      >
        {steps.map(({ date, name }, index) => (
          <Box
            key={name}
            component='li'
            sx={{
              alignItems: 'flex-end',
              display: 'flex',
              gap: 1,
              listStyle: 'none',
            }}
          >
            {index > 0 && (
              <ArrowForward
                aria-hidden
                className='rtl-flip'
                sx={{ color: 'text.tertiary', fontSize: 18, mb: 2.75 }}
              />
            )}
            <Box
              sx={{
                alignItems: 'center',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.5,
              }}
            >
              <Typography
                level='body-xs'
                sx={{
                  color: name === 'next' ? 'text.primary' : 'text.secondary',
                  fontWeight: name === 'next' ? 'lg' : 'md',
                  whiteSpace: 'nowrap',
                }}
              >
                {t(`taskPage.repeat.form.late.${name}`)}
              </Typography>
              <DateTile date={date} marked={name === 'next'} />
            </Box>
          </Box>
        ))}
      </Box>
      <Typography
        aria-live='polite'
        level='body-sm'
        sx={{ color: 'text.secondary', mt: 1 }}
      >
        {t(`taskPage.repeat.form.late.why.${way}`, {
          date: formatDate(missed, language),
        })}
      </Typography>
    </Box>
  )
}

const CustomRepeat = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const [start] = useState(() => toRepeatForm(task, task.nextDueDate))
  const [form, setForm] = useState(start)
  // The example keeps to the last complete answers while a day is swapped.
  const [complete, setComplete] = useState(start)
  const [showError, setShowError] = useState(false)

  // The time of day is the due date's, set from When.
  const anchor = { time: initialRepeatTime(task), timezone: timezone() }
  const change = next => {
    setForm(next)
    if (!getRepeatError(fromRepeatForm(next, anchor))) setComplete(next)
  }
  const repeat = fromRepeatForm(form, anchor)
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
      <RepeatForm form={form} onChange={change} />
      {complete.unit !== 'hours' &&
        !getRepeatError(fromRepeatForm(complete, anchor)) && (
          <LateExample anchor={anchor} form={complete} task={task} />
        )}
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
