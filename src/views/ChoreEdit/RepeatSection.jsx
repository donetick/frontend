import {
  Box,
  Button,
  Card,
  Checkbox,
  FormControl,
  FormHelperText,
  Grid,
  List,
  ListItem,
  Typography,
} from '@mui/joy'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../components/common/NumberInput'
import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { useUserProfile } from '../../queries/UserQueries'
import { isPlusAccount } from '../../utils/Helpers'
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
import ThingTriggerSection from './ThingTriggerSection'

const SCHEDULE_TYPE_OPTIONS = [
  { value: 'once', labelKey: 'taskEditor.oneTimeTask' },
  { value: 'repeat', labelKey: 'taskEditor.repeatingTask' },
  { value: 'always', labelKey: 'taskEditor.alwaysAvailable' },
  { value: 'trigger', labelKey: 'taskEditor.triggeredByAThing' },
]

const DAY_OCCURRENCE_VALUES = [1, 2, 3, 4, -1]

// -1 is the "last occurrence" sentinel; everything else keys off its number.
const occurrenceKey = value => (value === -1 ? 'last' : String(value))

const pillListSx = {
  '--List-gap': '8px',
  '--ListItem-radius': '20px',
}

// "Every [N] day(s)/week(s)/month(s)/year(s)" field shared by Daily/Yearly
// (their only customization) and as one of Weekly/Monthly's inline patterns.
const EveryNField = ({ cadence, frequency, onChange }) => {
  const { t } = useTranslation('chores')
  const unit = {
    daily: 'days',
    weekly: 'weeks',
    monthly: 'months',
    yearly: 'years',
  }[cadence]
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Typography>{t('repeat.every')}</Typography>
      <NumberInput
        min={1}
        max={1000}
        value={frequency}
        onValueChange={count => onChange(applyEveryNChange(cadence, count))}
      />
      <Typography>{t(`repeat.unit.${unit}`)}</Typography>
    </Box>
  )
}

// Weekday checkboxes, reused by Weekly's "Specific weekdays" and Monthly's
// "Nth weekday of the month" (which also shows the occurrence checkboxes).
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

  const toggleOccurrence = value => {
    const next = selectedOccurrences.includes(value)
      ? selectedOccurrences.filter(v => v !== value)
      : [...selectedOccurrences, value]
    onDaysChange({ ...frequencyMetadata, occurrences: next })
  }

  return (
    <Box>
      <Card>
        <List orientation='horizontal' wrap sx={pillListSx}>
          {DAYS.map(day => (
            <ListItem key={day}>
              <Checkbox
                checked={selectedDays.includes(day)}
                onClick={() => toggleDay(day)}
                overlay
                disableIcon
                variant='soft'
                label={t(`repeat.days.${day}`)}
              />
            </ListItem>
          ))}
        </List>
        <Button
          size='sm'
          variant='soft'
          color='neutral'
          onClick={() =>
            onDaysChange({
              ...frequencyMetadata,
              days: selectedDays.length === DAYS.length ? [] : [...DAYS],
            })
          }
          overlay
          disableIcon
        >
          {selectedDays.length === DAYS.length
            ? t('repeat.unselectAll')
            : t('repeat.selectAll')}
        </Button>
      </Card>

      {showOccurrences && (
        <Box sx={{ mt: 1.5 }}>
          <Typography level='body-sm' mb={1}>
            {t('repeat.selectOccurrences')}
          </Typography>
          <Typography level='body-xs' color='neutral' mb={1}>
            {t('repeat.occurrenceExample')}
          </Typography>
          <Card>
            <List orientation='horizontal' wrap sx={pillListSx}>
              {DAY_OCCURRENCE_VALUES.map(option => (
                <ListItem key={option}>
                  <Checkbox
                    checked={selectedOccurrences.includes(option)}
                    onChange={() => toggleOccurrence(option)}
                    overlay
                    disableIcon
                    variant='soft'
                    label={t(`repeat.occurrence.${occurrenceKey(option)}`)}
                  />
                </ListItem>
              ))}
            </List>
          </Card>
        </Box>
      )}
    </Box>
  )
}

// Month checkboxes + day-of-month number, reused by Monthly's "On day D of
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
      <Card>
        <List orientation='horizontal' wrap sx={pillListSx}>
          {MONTHS.map(month => (
            <ListItem key={month}>
              <Checkbox
                checked={selectedMonths.includes(month)}
                onClick={() => toggleMonth(month)}
                overlay
                disableIcon
                variant='soft'
                label={t(`repeat.months.${month}`)}
              />
            </ListItem>
          ))}
        </List>
        <Button
          size='sm'
          variant='soft'
          color='neutral'
          onClick={() =>
            onChange(
              {
                ...frequencyMetadata,
                months:
                  selectedMonths.length === MONTHS.length ? [] : [...MONTHS],
              },
              frequency,
            )
          }
          overlay
          disableIcon
        >
          {selectedMonths.length === MONTHS.length
            ? t('repeat.unselectAll')
            : t('repeat.selectAll')}
        </Button>
      </Card>
      <Box sx={{ display: 'flex', alignItems: 'center', mt: 1.5 }}>
        <Typography>{t('repeat.onThe')}</Typography>
        <NumberInput
          sx={{ width: '80px' }}
          min={1}
          max={31}
          value={frequency}
          onValueChange={count => onChange(frequencyMetadata, count)}
        />
        <Typography>{t('repeat.ofAboveMonths')}</Typography>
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
    <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5 }}>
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
    <Box sx={{ display: 'grid', gap: 1.5, mt: 1.5 }}>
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
          pattern={pattern}
          onScheduleChange={onScheduleChange}
        />
      )
    case 'monthly':
      return (
        <MonthlyPatternFields
          frequency={frequency}
          frequencyMetadata={frequencyMetadata}
          pattern={pattern}
          onScheduleChange={onScheduleChange}
        />
      )
    default:
      return null
  }
}

const RepeatSection = ({
  OnTriggerValidate,
  allUserThings,
  frequency,
  frequencyError,
  frequencyMetadata,
  frequencyType,
  isAttemptToSave,
  onFrequencyTypeUpdate,
  onScheduleChange,
  onTriggerUpdate,
  selectedThing,
  viewOnly = false,
}) => {
  const { data: userProfile } = useUserProfile({ enabled: !viewOnly })
  const { showPaywall } = usePaywall()
  const { t } = useTranslation('chores')

  const { cadence, pattern, scheduleType } = deriveScheduleUiState(
    frequencyType,
    frequencyMetadata,
  )

  return (
    <Box>
      <FormControl>
        <Typography level='h4'>{t('repeat.picker.scheduleType')}</Typography>
        <List orientation='horizontal' wrap sx={{ ...pillListSx, mt: 1 }}>
          {SCHEDULE_TYPE_OPTIONS.map(option => (
            <ListItem key={option.value}>
              <Checkbox
                checked={scheduleType === option.value}
                onClick={() => {
                  const mode = option.value
                  if (mode === 'trigger' && !isPlusAccount(userProfile)) {
                    showPaywall(PAYWALL_REASON.THING_TRIGGERS)
                    return
                  }
                  onFrequencyTypeUpdate(mode === 'repeat' ? 'daily' : mode)
                  if (mode !== 'trigger') onTriggerUpdate(null)
                }}
                overlay
                disableIcon
                variant='soft'
                label={t(option.labelKey)}
              />
            </ListItem>
          ))}
        </List>
      </FormControl>

      {scheduleType === 'repeat' && (
        <Card
          variant='plain'
          sx={{ mt: 2, p: 0, bgcolor: 'transparent', gap: 1.5 }}
        >
          <Typography level='h5'>{t('taskEditor.repeats')}</Typography>

          <List orientation='horizontal' wrap sx={pillListSx}>
            {CADENCES.map(item => (
              <ListItem key={item}>
                <Checkbox
                  checked={item === cadence}
                  onClick={() =>
                    onScheduleChange(
                      applyCadencePattern({
                        cadence: item,
                        pattern: null,
                        previousMetadata: frequencyMetadata,
                      }),
                    )
                  }
                  overlay
                  disableIcon
                  variant='soft'
                  label={t(`repeat.freqType.${item}`)}
                />
              </ListItem>
            ))}
          </List>

          {cadence === 'adaptive' && (
            <Typography>{t('repeat.freqMessage.adaptive')}</Typography>
          )}

          <Grid container spacing={1} mt={1}>
            <Grid item sm={12}>
              <CadenceFields
                cadence={cadence}
                frequency={frequency}
                frequencyMetadata={frequencyMetadata}
                pattern={pattern}
                onScheduleChange={onScheduleChange}
              />
            </Grid>
          </Grid>

          <FormControl error={Boolean(frequencyError)}>
            <FormHelperText error>{frequencyError}</FormHelperText>
          </FormControl>
        </Card>
      )}

      {scheduleType === 'trigger' && (
        <ThingTriggerSection
          things={allUserThings}
          onTriggerUpdate={onTriggerUpdate}
          onValidate={OnTriggerValidate}
          isAttemptToSave={isAttemptToSave}
          selected={selectedThing}
        />
      )}
    </Box>
  )
}

export default RepeatSection
