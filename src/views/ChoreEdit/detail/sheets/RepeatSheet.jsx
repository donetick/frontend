import { AllInclusive, AutoMode, Webhook } from '@mui/icons-material'
import { Box, FormHelperText, Radio, RadioGroup, Typography } from '@mui/joy'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../../components/common/ModalActions'
import { useLocalization } from '../../../../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../../../../contexts/PaywallContext'
import {
  getRepeatError,
  initialRepeatTime,
  isCustomFrequency,
  repeatFields,
} from '../../../../utils/TaskDraft'
import { DAYS } from '../../../../utils/WeekdayUtils'
import { RepeatOnSections, RepeatOnTypePicker } from '../../RepeatSection'
import ThingTriggerSection from '../../ThingTriggerSection'
import {
  describeRepeat,
  describeSchedule,
  isEveryWeekday,
} from '../describeRepeat'
import { useThings } from '../useThings'
import ChoiceSheet from './ChoiceSheet'
import FormSheet from './FormSheet'

const SIMPLE = ['daily', 'weekly', 'monthly', 'yearly']
const OTHER = ['adaptive', 'always', 'trigger']
// "Every 1 week" is just "every week", which reads better and is set in a tap.
const SIMPLE_BY_UNIT = {
  days: 'daily',
  months: 'monthly',
  weeks: 'weekly',
  years: 'yearly',
}
const UNIT_BY_SIMPLE = Object.fromEntries(
  Object.entries(SIMPLE_BY_UNIT).map(([unit, type]) => [type, unit]),
)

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
  if (SIMPLE.includes(type)) return type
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

/** What a custom repeat starts from: the task's own, or its simple one spelled out. */
const startingCustom = task => {
  const anchor = { time: initialRepeatTime(task), timezone: timezone() }
  if (isCustomFrequency(task.frequencyType)) {
    return {
      frequency: task.frequency || 1,
      // A deep copy: the day and month pickers edit their lists in place.
      frequencyMetadata: {
        ...structuredClone(task.frequencyMetadata || {}),
        ...anchor,
      },
      frequencyType: task.frequencyType,
    }
  }
  return {
    frequency: 1,
    frequencyMetadata: {
      ...anchor,
      unit: UNIT_BY_SIMPLE[task.frequencyType] || 'days',
    },
    frequencyType: 'interval',
  }
}

/** A custom repeat that is really a simple one is saved as that. */
const simplified = repeat => {
  const simple =
    repeat.frequencyType === 'interval' &&
    Number(repeat.frequency) === 1 &&
    SIMPLE_BY_UNIT[repeat.frequencyMetadata?.unit]
  return simple
    ? { ...plainRepeat(simple), isRolling: repeat.isRolling }
    : repeat
}

const CustomRepeat = ({ onBack, onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const [start] = useState(() => startingCustom(task))
  const [type, setType] = useState(start.frequencyType)
  const [frequency, setFrequency] = useState(start.frequency)
  const [metadata, setMetadata] = useState(start.frequencyMetadata)
  const [isRolling, setIsRolling] = useState(Boolean(task.isRolling))
  const [showError, setShowError] = useState(false)

  const repeat = {
    frequency,
    frequencyMetadata: metadata,
    frequencyType: type,
    isRolling,
  }
  const error = getRepeatError(repeat)

  return (
    <FormSheet
      title={t('taskPage.repeat.customTitle')}
      size='md'
      tertiary={{ label: t('common:back'), onClick: onBack }}
      onClose={onClose}
      onDone={() => {
        if (error) {
          setShowError(true)
          return
        }
        onClose()
        onSave(repeatFields(task, simplified(repeat)))
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <RepeatOnTypePicker
          frequencyMetadata={metadata}
          frequencyType={type}
          onFrequencyMetadataUpdate={setMetadata}
          onFrequencyTypeUpdate={setType}
          onFrequencyUpdate={setFrequency}
        />
        {/* The time of day is the due date's, set from When. */}
        <RepeatOnSections
          frequency={frequency}
          frequencyMetadata={metadata}
          frequencyType={type}
          onFrequencyMetadataUpdate={setMetadata}
          onFrequencyUpdate={setFrequency}
        />
        <Box>
          <Typography level='title-sm' id='repeat-from' sx={{ mb: 1 }}>
            {t('taskPage.repeat.countFrom')}
          </Typography>
          <RadioGroup
            aria-labelledby='repeat-from'
            value={isRolling ? 'done' : 'due'}
            onChange={event => setIsRolling(event.target.value === 'done')}
            sx={{ gap: 1, m: 0 }}
          >
            {['due', 'done'].map(value => (
              <Radio
                key={value}
                value={value}
                label={
                  <>
                    {t(`taskPage.repeat.from.${value}`)}
                    <Typography
                      level='body-sm'
                      sx={{ color: 'text.secondary', display: 'block' }}
                    >
                      {t(`taskPage.repeat.fromHint.${value}`)}
                    </Typography>
                  </>
                }
              />
            ))}
          </RadioGroup>
        </Box>
        {showError && error && (
          <FormHelperText
            role='alert'
            sx={{ color: 'danger.plainColor', m: 0 }}
          >
            {t(error)}
          </FormHelperText>
        )}
      </Box>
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
      tertiary={{ label: t('common:back'), onClick: onBack }}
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
