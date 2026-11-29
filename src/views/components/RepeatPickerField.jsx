import { Close, Repeat } from '@mui/icons-material'
import {
  Box,
  Button,
  Checkbox,
  IconButton,
  List,
  ListItem,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../components/common/ModalActions'
import NumberInput from '../../components/common/NumberInput'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import { getRecurrentChipText } from '../../utils/ChoreCardHelpers'
import { MONTHS } from '../../utils/MonthUtils'
import {
  applyCadencePattern,
  applyEveryNChange,
  CADENCES,
  deriveScheduleUiState,
  MONTHLY_PATTERNS,
  WEEKLY_PATTERNS,
} from '../../utils/RepeatScheduling'
import { DAYS } from '../../utils/WeekdayUtils'

// 'always' has no separate top-level Schedule Type control in this compact
// picker (unlike ChoreEdit.jsx), so it stays as a 6th chip alongside the
// Cadence set.
const FREQUENCY_TYPES = [...CADENCES, 'always']

const OCCURRENCE_VALUES = [1, 2, 3, 4, -1]

// -1 is the "last occurrence" sentinel; everything else keys off its number.
const occurrenceKey = value => (value === -1 ? 'last' : String(value))

const defaultMetadata = () => ({
  unit: 'days',
  time: moment(moment(new Date()).format('YYYY-MM-DD') + 'T18:00').format(),
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
})

const initLocalState = value => {
  if (!value) {
    return {
      frequencyType: 'daily',
      frequency: 1,
      frequencyMetadata: defaultMetadata(),
    }
  }

  const { frequency, frequencyMetadata, frequencyType } = value
  return {
    frequencyType,
    frequency: frequency ?? 1,
    frequencyMetadata: {
      ...defaultMetadata(),
      ...frequencyMetadata,
    },
  }
}

// Shared section label
const SectionLabel = ({ children }) => (
  <Typography
    level='body-xs'
    sx={{
      color: 'text.tertiary',
      mb: 0.75,
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
    }}
  >
    {children}
  </Typography>
)

const pillListSx = {
  '--List-gap': '8px',
  '--ListItem-radius': '20px',
}

// "Every [N] ___" field shared by Daily/Yearly (their only customization)
// and as one of Weekly/Monthly's inline patterns.
const EveryNField = ({ cadence, frequency, onChange }) => {
  const { t } = useTranslation('chores')
  const unit = {
    daily: 'days',
    weekly: 'weeks',
    monthly: 'months',
    yearly: 'years',
  }[cadence]
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <SectionLabel>{t('repeat.picker.repeatEvery')}</SectionLabel>
      <NumberInput
        size='sm'
        value={frequency}
        min={1}
        max={999}
        selectOnFocus
        onValueChange={count => onChange(applyEveryNChange(cadence, count))}
        sx={{ width: 72 }}
      />
      <Typography level='body-sm'>{t(`repeat.unit.${unit}`)}</Typography>
    </Box>
  )
}

// Weekday pills, reused by Weekly's "Specific weekdays" and Monthly's
// "Nth weekday of the month" (which also shows the occurrence pills).
const WeekdaySelector = ({
  frequencyMetadata,
  onDaysChange,
  showOccurrences,
}) => {
  const { t } = useTranslation('chores')
  const selectedDays = frequencyMetadata?.days || []
  const selectedOccurrences = frequencyMetadata?.occurrences || []

  const toggleDay = day => {
    const next = selectedDays.includes(day)
      ? selectedDays.filter(d => d !== day)
      : [...selectedDays, day]
    onDaysChange({ ...frequencyMetadata, days: next })
  }

  const toggleOccurrence = val => {
    const next = selectedOccurrences.includes(val)
      ? selectedOccurrences.filter(v => v !== val)
      : [...selectedOccurrences, val]
    onDaysChange({ ...frequencyMetadata, occurrences: next })
  }

  return (
    <Box>
      <SectionLabel>{t('repeat.picker.days')}</SectionLabel>
      <List orientation='horizontal' wrap sx={pillListSx}>
        {DAYS.map(day => (
          <ListItem key={day}>
            <Checkbox
              checked={selectedDays.includes(day)}
              onClick={() => toggleDay(day)}
              overlay
              disableIcon
              variant='soft'
              label={t(`repeat.daysShort.${day}`)}
            />
          </ListItem>
        ))}
      </List>

      {showOccurrences && (
        <Box sx={{ mt: 1.5 }}>
          <SectionLabel>{t('repeat.picker.occurrences')}</SectionLabel>
          <List orientation='horizontal' wrap sx={pillListSx}>
            {OCCURRENCE_VALUES.map(opt => (
              <ListItem key={opt}>
                <Checkbox
                  checked={selectedOccurrences.includes(opt)}
                  onClick={() => toggleOccurrence(opt)}
                  overlay
                  disableIcon
                  variant='soft'
                  label={t(`repeat.occurrenceShort.${occurrenceKey(opt)}`)}
                />
              </ListItem>
            ))}
          </List>
        </Box>
      )}
    </Box>
  )
}

// Month pills + day-of-month number, reused by Monthly's "On day D of
// [months]" pattern.
const DayOfMonthSelector = ({ frequency, frequencyMetadata, onChange }) => {
  const { t } = useTranslation('chores')
  const selectedMonths = frequencyMetadata?.months || []

  const toggleMonth = month => {
    const next = selectedMonths.includes(month)
      ? selectedMonths.filter(m => m !== month)
      : [...selectedMonths, month]
    onChange({ ...frequencyMetadata, months: next }, frequency)
  }

  return (
    <Box>
      <SectionLabel>{t('repeat.picker.months')}</SectionLabel>
      <List orientation='horizontal' wrap sx={pillListSx}>
        {MONTHS.map(month => (
          <ListItem key={month}>
            <Checkbox
              checked={selectedMonths.includes(month)}
              onClick={() => toggleMonth(month)}
              overlay
              disableIcon
              variant='soft'
              label={t(`repeat.monthsShort.${month}`)}
            />
          </ListItem>
        ))}
      </List>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 2 }}>
        <SectionLabel>{t('repeat.picker.dayOfMonth')}</SectionLabel>
        <NumberInput
          size='sm'
          value={frequency}
          min={1}
          max={31}
          selectOnFocus
          onValueChange={count => onChange(frequencyMetadata, count)}
          sx={{ width: 72 }}
        />
      </Box>
    </Box>
  )
}

const WeeklyPatternFields = ({
  frequency,
  frequencyMetadata,
  onScheduleChange,
  pattern,
}) => {
  const { t } = useTranslation('chores')

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <List orientation='horizontal' wrap sx={pillListSx}>
        {WEEKLY_PATTERNS.map(value => (
          <ListItem key={value}>
            <Checkbox
              checked={(pattern || WEEKLY_PATTERNS[0]) === value}
              onClick={() =>
                onScheduleChange(
                  applyCadencePattern({
                    cadence: 'weekly',
                    pattern: value === WEEKLY_PATTERNS[0] ? null : value,
                    previousMetadata: frequencyMetadata,
                  }),
                )
              }
              overlay
              disableIcon
              variant='soft'
              label={t(`repeat.pattern.${value}`)}
            />
          </ListItem>
        ))}
      </List>

      {pattern === 'every_n_weeks' && (
        <EveryNField
          cadence='weekly'
          frequency={frequency}
          onChange={onScheduleChange}
        />
      )}
      {pattern === 'specific_weekdays' && (
        <WeekdaySelector
          frequencyMetadata={frequencyMetadata}
          onDaysChange={metadata =>
            onScheduleChange({
              frequencyType: 'days_of_the_week',
              frequency,
              frequencyMetadata: metadata,
            })
          }
          showOccurrences={false}
        />
      )}
    </Box>
  )
}

const MonthlyPatternFields = ({
  frequency,
  frequencyMetadata,
  onScheduleChange,
  pattern,
}) => {
  const { t } = useTranslation('chores')

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <List orientation='horizontal' wrap sx={pillListSx}>
        {MONTHLY_PATTERNS.map(value => (
          <ListItem key={value}>
            <Checkbox
              checked={(pattern || MONTHLY_PATTERNS[0]) === value}
              onClick={() =>
                onScheduleChange(
                  applyCadencePattern({
                    cadence: 'monthly',
                    pattern: value === MONTHLY_PATTERNS[0] ? null : value,
                    previousMetadata: frequencyMetadata,
                  }),
                )
              }
              overlay
              disableIcon
              variant='soft'
              label={t(`repeat.pattern.${value}`)}
            />
          </ListItem>
        ))}
      </List>

      {pattern === 'every_n_months' && (
        <EveryNField
          cadence='monthly'
          frequency={frequency}
          onChange={onScheduleChange}
        />
      )}
      {pattern === 'day_of_month' && (
        <DayOfMonthSelector
          frequency={frequency}
          frequencyMetadata={frequencyMetadata}
          onChange={(metadata, count) =>
            onScheduleChange({
              frequencyType: 'day_of_the_month',
              frequency: count,
              frequencyMetadata: metadata,
            })
          }
        />
      )}
      {pattern === 'nth_weekday' && (
        <WeekdaySelector
          frequencyMetadata={frequencyMetadata}
          onDaysChange={metadata =>
            onScheduleChange({
              frequencyType: 'days_of_the_week',
              frequency,
              frequencyMetadata: metadata,
            })
          }
          showOccurrences
        />
      )}
    </Box>
  )
}

const CadenceFields = ({
  cadence,
  frequency,
  frequencyMetadata,
  onScheduleChange,
  pattern,
}) => {
  switch (cadence) {
    case 'daily':
      return (
        <EveryNField
          cadence='daily'
          frequency={frequency}
          onChange={onScheduleChange}
        />
      )
    case 'yearly':
      return (
        <EveryNField
          cadence='yearly'
          frequency={frequency}
          onChange={onScheduleChange}
        />
      )
    case 'weekly':
      return (
        <WeeklyPatternFields
          frequency={frequency}
          frequencyMetadata={frequencyMetadata}
          onScheduleChange={onScheduleChange}
          pattern={pattern}
        />
      )
    case 'monthly':
      return (
        <MonthlyPatternFields
          frequency={frequency}
          frequencyMetadata={frequencyMetadata}
          onScheduleChange={onScheduleChange}
          pattern={pattern}
        />
      )
    default:
      return null
  }
}

const RepeatPickerField = ({
  emptyDisplay = 'icon-text',
  onChange,
  onClear,
  size = 'sm',
  value,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [localFrequencyType, setLocalFrequencyType] = useState('daily')
  const [localFrequency, setLocalFrequency] = useState(1)
  const [localFrequencyMetadata, setLocalFrequencyMetadata] =
    useState(defaultMetadata)
  const { ResponsiveModal } = useResponsiveModal()
  const { t } = useTranslation('chores')

  useEffect(() => {
    if (!isOpen) return
    const init = initLocalState(value)
    setLocalFrequencyType(init.frequencyType)
    setLocalFrequency(init.frequency)
    setLocalFrequencyMetadata(init.frequencyMetadata)
  }, [isOpen, value])

  const hasRepeat = Boolean(value)
  const shouldShowLabel = hasRepeat || emptyDisplay === 'icon-text'
  const displayLabel = hasRepeat
    ? getRecurrentChipText(value)
    : t('repeat.picker.trigger')

  const { cadence, pattern } = deriveScheduleUiState(
    localFrequencyType,
    localFrequencyMetadata,
  )
  const activeChip = localFrequencyType === 'always' ? 'always' : cadence

  const applySchedule = next => {
    setLocalFrequencyType(next.frequencyType)
    setLocalFrequency(next.frequency)
    setLocalFrequencyMetadata(next.frequencyMetadata)
  }

  const handleChipSelect = chip => {
    if (chip === 'always') {
      setLocalFrequencyType('always')
      setLocalFrequency(1)
      setLocalFrequencyMetadata(defaultMetadata())
      return
    }
    applySchedule(
      applyCadencePattern({
        cadence: chip,
        pattern: null,
        previousMetadata: localFrequencyMetadata,
      }),
    )
  }

  const handleSave = () => {
    onChange({
      frequencyType: localFrequencyType,
      frequency: localFrequency,
      frequencyMetadata: localFrequencyMetadata,
    })
    setIsOpen(false)
  }

  return (
    <>
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Button
          size={size}
          variant={hasRepeat ? 'soft' : 'outlined'}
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
          <Repeat sx={{ fontSize: '20px' }} />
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

        {hasRepeat && onClear && (
          <IconButton
            aria-label={t('repeat.picker.clearAria')}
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

      <ResponsiveModal
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('repeat.picker.modalTitle')}
        footer={
          <ModalActions
            tertiary={
              hasRepeat
                ? {
                    label: t('repeat.picker.remove'),
                    color: 'danger',
                    onClick: () => {
                      onClear?.()
                      setIsOpen(false)
                    },
                  }
                : undefined
            }
            secondary={{
              label: t('common:cancel'),
              onClick: () => setIsOpen(false),
            }}
            primary={{ label: t('repeat.picker.apply'), onClick: handleSave }}
          />
        }
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Box>
            <SectionLabel>{t('repeat.picker.frequency')}</SectionLabel>
            <List orientation='horizontal' wrap sx={pillListSx}>
              {FREQUENCY_TYPES.map(type => (
                <ListItem key={type}>
                  <Checkbox
                    checked={activeChip === type}
                    onClick={() => handleChipSelect(type)}
                    overlay
                    disableIcon
                    variant='soft'
                    label={t(`repeat.freqType.${type}`)}
                  />
                </ListItem>
              ))}
            </List>
          </Box>

          {cadence === 'adaptive' && (
            <Typography level='body-sm'>
              {t('repeat.freqMessage.adaptive')}
            </Typography>
          )}

          {cadence && cadence !== 'adaptive' && (
            <CadenceFields
              cadence={cadence}
              frequency={localFrequency}
              frequencyMetadata={localFrequencyMetadata}
              onScheduleChange={applySchedule}
              pattern={pattern}
            />
          )}
        </Box>
      </ResponsiveModal>
    </>
  )
}

export default RepeatPickerField
