import { Box, FormHelperText, Radio, RadioGroup, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PAYWALL_REASON, usePaywall } from '../../../../contexts/PaywallContext'
import { getTaskKind, TASK_KIND } from '../../../../utils/TaskDetail'
import {
  getRepeatError,
  initialRepeatTime,
  isCustomFrequency,
  repeatFields,
} from '../../../../utils/TaskDraft'
import { RepeatOnSections, RepeatOnTypePicker } from '../../RepeatSection'
import ThingTriggerSection from '../../ThingTriggerSection'
import { useThings } from '../useThings'
import FormSheet from './FormSheet'
import Pills from './Pills'

const SIMPLE = ['daily', 'weekly', 'monthly', 'yearly']
const CUSTOM = 'custom'

const toChoice = type =>
  isCustomFrequency(type)
    ? CUSTOM
    : !type || type === 'no_repeat'
      ? 'once'
      : type

const RepeatSheet = ({ onClose, onSave, task }) => {
  const { t } = useTranslation('chores')
  const { isPlus, showPaywall } = usePaywall()
  const { data: things, isError: thingsFailed } = useThings()
  const [type, setType] = useState(task.frequencyType || 'once')
  const [frequency, setFrequency] = useState(task.frequency || 1)
  // A deep copy: the day and month pickers edit their lists in place.
  const [metadata, setMetadata] = useState(() => ({
    ...structuredClone(task.frequencyMetadata || {}),
    ...(isCustomFrequency(task.frequencyType) && {
      time: initialRepeatTime(task),
    }),
  }))
  const [isRolling, setIsRolling] = useState(Boolean(task.isRolling))
  const [thingChore, setThingChore] = useState(task.thingChore || null)
  const [triggerValid, setTriggerValid] = useState(false)
  const [showError, setShowError] = useState(false)

  const repeat = {
    frequency,
    frequencyMetadata: metadata,
    frequencyType: type,
    isRolling,
    thingChore,
  }
  const kind = getTaskKind(repeat)
  const error =
    kind === TASK_KIND.TRIGGER
      ? triggerValid
        ? null
        : 'taskEditor.chooseThingCondition'
      : getRepeatError(repeat)

  const choose = choice => {
    setShowError(false)
    if (choice === 'trigger' && !isPlus && task.frequencyType !== 'trigger') {
      showPaywall(PAYWALL_REASON.THING_TRIGGERS)
      return
    }
    if (choice !== CUSTOM) {
      setType(choice)
      setFrequency(1)
      return
    }
    if (isCustomFrequency(type)) return
    setType('interval')
    setFrequency(1)
    setMetadata({
      time: initialRepeatTime(task),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      unit: 'days',
    })
  }

  const done = () => {
    if (error) {
      setShowError(true)
      return
    }
    onClose()
    onSave(repeatFields(task, repeat))
  }

  const label = value => t(`taskPage.repeat.options.${value}`)
  const options = values =>
    values.map(value => ({ label: label(value), value }))

  return (
    <FormSheet
      title={t('taskPage.repeat.title')}
      size='md'
      onClose={onClose}
      onDone={done}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Pills
          aria-label={t('taskPage.repeat.title')}
          value={toChoice(type)}
          options={options(['once', ...SIMPLE, CUSTOM])}
          onChange={choose}
        />
        {isCustomFrequency(type) && (
          <>
            <RepeatOnTypePicker
              frequencyMetadata={metadata}
              frequencyType={type}
              onFrequencyMetadataUpdate={setMetadata}
              onFrequencyTypeUpdate={setType}
              onFrequencyUpdate={setFrequency}
            />
            <RepeatOnSections
              frequency={frequency}
              frequencyMetadata={metadata}
              frequencyType={type}
              onFrequencyMetadataUpdate={setMetadata}
              onFrequencyUpdate={setFrequency}
              showTimePicker
            />
          </>
        )}

        {kind === TASK_KIND.REPEATING && type !== 'adaptive' && (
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
        )}

        {/* A custom repeat has enough to set already. */}
        {!isCustomFrequency(type) && (
          <Box>
            <Typography level='title-sm' sx={{ mb: 1 }}>
              {t('taskPage.repeat.noSchedule')}
            </Typography>
            <Pills
              aria-label={t('taskPage.repeat.noSchedule')}
              value={type}
              options={options(['adaptive', 'always', 'trigger'])}
              onChange={choose}
            />
            {['adaptive', 'always'].includes(type) && (
              <Typography
                level='body-sm'
                sx={{ color: 'text.secondary', mt: 1 }}
              >
                {t(`taskPage.repeat.hints.${type}`)}
              </Typography>
            )}
          </Box>
        )}

        {type === 'trigger' && things && (
          <ThingTriggerSection
            selected={thingChore}
            things={things}
            onTriggerUpdate={({ condition, thing, triggerState }) =>
              setThingChore({ condition, thingId: thing.id, triggerState })
            }
            onValidate={setTriggerValid}
          />
        )}
        {type === 'trigger' && thingsFailed && (
          <Typography level='body-sm' color='danger'>
            {t('taskEditor.unableToLoadThingsReloadToTry')}
          </Typography>
        )}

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

export default RepeatSheet
