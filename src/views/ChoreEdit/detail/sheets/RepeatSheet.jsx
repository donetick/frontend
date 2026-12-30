import { AllInclusive, AutoMode, Webhook } from '@mui/icons-material'
import { Box, Skeleton, Typography } from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../../components/common/ModalActions'
import { useLocalization } from '../../../../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../../../../contexts/PaywallContext'
import { formatRepeatDay } from '../../../../utils/ChoreCardHelpers'
import {
  fromRepeatForm,
  isSimpleFrequency,
  lateExample,
  toRepeatForm,
  upcomingDates,
} from '../../../../utils/CustomRepeat'
import { supportsBounds } from '../../../../utils/RepeatBounds'
import {
  getRepeatError,
  initialRepeatTime,
  isCustomFrequency,
  repeatFields,
} from '../../../../utils/TaskDraft'
import { isValidTrigger } from '../../../../utils/ThingTrigger'
import { DAYS } from '../../../../utils/WeekdayUtils'
import ThingTriggerSection from '../../ThingTriggerSection'
import { describeBounds } from '../describeBounds'
import {
  describeRepeat,
  describeSchedule,
  isEveryWeekday,
} from '../describeRepeat'
import { describeTrigger, useTriggerText } from '../describeTrigger'
import { useThings } from '../useThings'
import ChoiceSheet from './ChoiceSheet'
import DateTile from './DateTile'
import ExampleSteps from './ExampleSteps'
import { SheetSummary } from './FormParts'
import FormSheet from './FormSheet'
import RepeatBoundsSheet from './RepeatBoundsSheet'
import RepeatForm from './RepeatForm'

const OTHER = ['adaptive', 'always', 'trigger']

const VIEW = Object.freeze({
  BOUNDS: 'bounds',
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

/** The dates that the choices above it lead to. */
const UpcomingDates = ({ anchor, form, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  // Only the first date is known when the others wait for it to be done.
  const dates = upcomingDates(
    task,
    fromRepeatForm(form, anchor),
    form.afterDone ? 1 : 4,
  )
  return (
    <Box sx={{ pb: 1, pt: 1.5 }}>
      <Typography level='body-sm' sx={{ color: 'text.secondary', mb: 1 }}>
        {t('taskPage.repeat.form.comingUp')}
      </Typography>
      <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
        <Box component='span' sx={visuallyHidden}>
          {dates.map(date => formatDate(date, language)).join(', ')}
        </Box>
        <Box aria-hidden sx={{ display: 'flex', flexShrink: 0, gap: 1 }}>
          {dates.map(date => (
            <DateTile key={date.valueOf()} date={date} />
          ))}
        </Box>
        {form.afterDone && (
          <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
            {t('taskPage.repeat.form.restDepend')}
          </Typography>
        )}
      </Box>
    </Box>
  )
}

/** What the "Next date" choice means, played out for a task done late. */
const LateExample = ({ anchor, form, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const { done, due, missed, next } = lateExample(task, form, anchor)
  const way = form.afterDone ? 'done' : form.skipMissed ? 'skip' : 'schedule'
  const steps = { done, due, next }
  return (
    <ExampleSteps
      title={t('taskPage.repeat.form.late.title')}
      steps={['due', 'done', 'next'].map(name => ({
        label: t(`taskPage.repeat.form.late.${name}`),
        name,
        tile: <DateTile date={steps[name]} marked={name === 'next'} />,
      }))}
    >
      {t(`taskPage.repeat.form.late.why.${way}`, {
        date: formatDate(missed, language),
      })}
    </ExampleSteps>
  )
}

const CustomRepeat = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const [start] = useState(() => toRepeatForm(task, task.nextDueDate))
  const [form, setForm] = useState(start)
  // The dates keep to the last complete answers while a day is swapped.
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
  // Within a day, dates say nothing.
  const showsDates =
    complete.unit !== 'hours' &&
    !getRepeatError(fromRepeatForm(complete, anchor))
  const isUnchanged =
    (isSimpleFrequency(task.frequencyType) ||
      isCustomFrequency(task.frequencyType)) &&
    JSON.stringify(form) === JSON.stringify(start)

  return (
    <FormSheet
      title={t('taskPage.repeat.customTitle')}
      description={
        <SheetSummary
          isAlert={Boolean(error) && showError}
          isMissing={Boolean(error)}
        >
          {error ? t(error) : describeRepeat(repeat, t)}
        </SheetSummary>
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
      <RepeatForm
        form={form}
        preview={
          showsDates && (
            <UpcomingDates anchor={anchor} form={complete} task={task} />
          )
        }
        onChange={change}
      />
      {showsDates && (
        <LateExample anchor={anchor} form={complete} task={task} />
      )}
    </FormSheet>
  )
}

const ThingTrigger = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { data: things, isError: thingsFailed } = useThings({ fresh: true })
  const [trigger, setTrigger] = useState(task.thingChore || null)
  const [showError, setShowError] = useState(false)

  const thing = things?.find(item => item.id === trigger?.thingId)
  const isValid = isValidTrigger(thing, trigger)
  const isAlert = showError && !isValid
  const isUnchanged =
    JSON.stringify(trigger) === JSON.stringify(task.thingChore || null)

  return (
    <FormSheet
      title={t('taskPage.repeat.options.trigger')}
      description={
        things?.length > 0 && (
          <SheetSummary isAlert={isAlert} isMissing={!isValid}>
            {isValid
              ? describeTrigger(thing, trigger, t)
              : t(`taskPage.trigger.${thing ? 'errValue' : 'errThing'}`, {
                  name: thing?.name,
                })}
          </SheetSummary>
        )
      }
      onBack={onBack}
      onClose={onClose}
      onDone={
        things?.length > 0
          ? () => {
              if (!isValid) {
                setShowError(true)
                return
              }
              onClose()
              if (isUnchanged) return
              onSave(
                repeatFields(task, {
                  ...plainRepeat('trigger'),
                  thingChore: trigger,
                }),
              )
            }
          : undefined
      }
    >
      {things && (
        <ThingTriggerSection
          things={things}
          value={trigger}
          onChange={setTrigger}
        />
      )}
      {!things && !thingsFailed && (
        <Box aria-hidden sx={{ display: 'grid', gap: 1 }}>
          {[1, 2, 3].map(row => (
            <Skeleton key={row} variant='rectangular' height={48} />
          ))}
        </Box>
      )}
      {!things && thingsFailed && (
        <Typography level='body-sm' color='danger' role='alert'>
          {t('taskEditor.unableToLoadThingsReloadToTry')}
        </Typography>
      )}
    </FormSheet>
  )
}

/**
 * How a task repeats. The usual ones are a single tap, worded from the due
 * date ("Every week on Monday"). Custom patterns and the kinds without a fixed
 * schedule are one step further in, and so is when it all ends. `showBounds` is
 * off where that has a row of its own.
 */
const RepeatSheet = ({ onClose, onSave, showBounds = true, task }) => {
  const { t } = useTranslation('chores')
  const { language } = useLocalization()
  const { isPlus, showPaywall } = usePaywall()
  const current = choiceOf(task)
  const triggerText = useTriggerText(task)
  // Someone changing what sets a task off wants that, not the list of repeats.
  const [view, setView] = useState(
    task.frequencyType === 'trigger' ? VIEW.TRIGGER : VIEW.PRESETS,
  )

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
  if (view === VIEW.BOUNDS) {
    return (
      <RepeatBoundsSheet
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
            (type === 'trigger' && triggerText) ||
            t(`taskPage.repeat.hints.${type}`),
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
      day: formatRepeatDay(anchor.date()),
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
            current === VIEW.OTHER
              ? triggerText || describeSchedule(task, t)
              : undefined,
          label: t('taskPage.repeat.other'),
          onClick: () => setView(VIEW.OTHER),
          selected: current === VIEW.OTHER,
          value: VIEW.OTHER,
        },
        showBounds &&
          supportsBounds(task) && {
            detail:
              describeBounds(task, t, language) || t('taskPage.bounds.none'),
            label: t('taskPage.bounds.title'),
            onClick: () => setView(VIEW.BOUNDS),
            selected: false,
            value: VIEW.BOUNDS,
          },
      ].filter(Boolean)}
    />
  )
}

export default RepeatSheet
