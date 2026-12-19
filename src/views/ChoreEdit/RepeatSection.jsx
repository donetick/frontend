import {
  Box,
  Button,
  Checkbox,
  FormControl,
  FormHelperText,
  Input,
  List,
  ListItem,
  Option,
  Radio,
  RadioGroup,
  Select,
  Typography,
} from '@mui/joy'
import moment from 'moment'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import NumberInput from '../../components/common/NumberInput'
import { useLocalization } from '../../contexts/LocalizationContext'
import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import { useUserProfile } from '../../queries/UserQueries'
import { isPlusAccount } from '../../utils/Helpers'
import { DAYS, sortWeekdays } from '../../utils/WeekdayUtils'
import ThingTriggerSection from './ThingTriggerSection'

const FREQUENCY_TYPES_RADIOS = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'adaptive',
  'always',
  'custom',
]

const FREQUENCY_TYPE_WITH_MESSAGE = ['adaptive', 'custom', 'always']
const REPEAT_ON_TYPE = ['interval', 'days_of_the_week', 'day_of_the_month']
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

const WEEK_PATTERNS = ['every_week', 'week_of_month']

const DAY_OCCURRENCE_VALUES = [1, 2, 3, 4, -1]

// -1 is the "last occurrence" sentinel; everything else keys off its number.
const occurrenceKey = value => (value === -1 ? 'last' : String(value))

// Every group of pills in this section reads as one control, so they all share
// the same label treatment and the same gap between rows.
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
  p: 0,
}

// Each option block sits the same distance below the one before it, whichever
// branch of the switch rendered it.
const GROUP_GAP = 2

// Helper function to generate schedule preview text
const generateSchedulePreview = (metadata, formatTimeFn, t) => {
  if (!metadata?.days?.length) return ''

  const dayNames = sortWeekdays(metadata.days)
    .map(day => t(`repeat.daysShort.${day}`))
    .join(', ')

  const timeStr = metadata.time
    ? formatTimeFn(metadata.time)
    : t('repeat.defaultTime')

  if (
    metadata.weekPattern === 'week_of_month' &&
    metadata.occurrences?.length
  ) {
    const occurrenceStr = metadata.occurrences
      .map(w => t(`repeat.ordinal.${occurrenceKey(w)}`))
      .join(', ')
    return t('repeat.previewOccurrence', {
      occurrences: occurrenceStr,
      days: dayNames,
      time: timeStr,
    })
  }

  return t('repeat.previewEvery', { days: dayNames, time: timeStr })
}

// "Select all" is a secondary affordance next to the pills, so it reads as
// quiet helper text rather than competing with the group labels above it.
const SelectAllButton = ({ allSelected, onClick }) => {
  const { t } = useTranslation('chores')
  return (
    <Button
      size='sm'
      variant='plain'
      color='neutral'
      onClick={onClick}
      sx={{
        alignSelf: 'flex-start',
        mt: 0.75,
        px: 0.75,
        minHeight: 0,
        py: 0.25,
        fontSize: 'xs',
        fontWeight: 'md',
        color: 'text.tertiary',
      }}
    >
      {allSelected ? t('repeat.unselectAll') : t('repeat.selectAll')}
    </Button>
  )
}

export const RepeatOnSections = ({
  frequency,
  frequencyMetadata,
  frequencyType,
  onFrequencyMetadataUpdate,
  onFrequencyUpdate,
  // The editor drives time-of-day from the due-date Time field and syncs it
  // into frequencyMetadata; standalone users (the landing demo) need the
  // picker here or they have no way to set it at all.
  showTimePicker = false,
}) => {
  const { fmt } = useLocalization()
  const { t } = useTranslation('chores')
  // if time on frequencyMetadata is not set, try to set it to the nextDueDate if available,
  // otherwise set it to 18:00 of the current day
  useEffect(() => {
    if (!frequencyMetadata?.time) {
      frequencyMetadata.time = moment(
        moment(new Date()).format('YYYY-MM-DD') + 'T' + '18:00',
      ).format()
    }
    // Initialize weekPattern if not set
    if (!frequencyMetadata?.weekPattern) {
      onFrequencyMetadataUpdate({
        ...frequencyMetadata,
        weekPattern: 'every_week',
        occurrences: [],
      })
    }
  }, [frequencyMetadata, onFrequencyMetadataUpdate])

  const timePickerComponent = showTimePicker && (
    <Box>
      <SectionLabel>{t('repeat.picker.timeOfDay')}</SectionLabel>
      <Input
        type='time'
        size='sm'
        sx={{ width: 120 }}
        defaultValue={moment(frequencyMetadata?.time).format('HH:mm')}
        onChange={e => {
          onFrequencyMetadataUpdate({
            ...frequencyMetadata,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            time: moment(
              moment(new Date()).format('YYYY-MM-DD') + 'T' + e.target.value,
            ).format(),
          })
        }}
      />
    </Box>
  )

  switch (frequencyType) {
    case 'interval':
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>
          <Box>
            <SectionLabel>{t('repeat.picker.repeatEvery')}</SectionLabel>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                flexWrap: 'wrap',
              }}
            >
              <NumberInput
                size='sm'
                min={1}
                max={1000}
                value={frequency}
                onValueChange={onFrequencyUpdate}
                sx={{ width: 72 }}
              />
              <Select
                size='sm'
                placeholder={t('repeat.unitPlaceholder')}
                value={frequencyMetadata?.unit || 'days'}
                sx={{ minWidth: 120 }}
              >
                {['hours', 'days', 'weeks', 'months', 'years'].map(item => (
                  <Option
                    key={item}
                    value={item}
                    onClick={() => {
                      onFrequencyMetadataUpdate({
                        ...frequencyMetadata,
                        unit: item,
                      })
                    }}
                  >
                    {t(`repeat.unit.${item}`)}
                  </Option>
                ))}
              </Select>
            </Box>
          </Box>
          {timePickerComponent}
        </Box>
      )
    case 'days_of_the_week':
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>
          <Box>
            <SectionLabel>{t('repeat.picker.days')}</SectionLabel>
            <Box sx={{ display: 'flex', flexDirection: 'column' }}>
              <List orientation='horizontal' wrap sx={pillListSx}>
                {DAYS.map(item => (
                  <ListItem key={item}>
                    <Checkbox
                      checked={frequencyMetadata?.days?.includes(item) || false}
                      onClick={() => {
                        const newDaysOfTheWeek = frequencyMetadata['days'] || []
                        if (newDaysOfTheWeek.includes(item)) {
                          newDaysOfTheWeek.splice(
                            newDaysOfTheWeek.indexOf(item),
                            1,
                          )
                        } else {
                          newDaysOfTheWeek.push(item)
                        }

                        onFrequencyMetadataUpdate({
                          ...frequencyMetadata,
                          days: sortWeekdays(newDaysOfTheWeek),
                        })
                      }}
                      overlay
                      disableIcon
                      variant='soft'
                      label={t(`repeat.daysShort.${item}`)}
                    />
                  </ListItem>
                ))}
              </List>
              <SelectAllButton
                allSelected={frequencyMetadata?.days?.length === 7}
                onClick={() => {
                  if (frequencyMetadata?.days?.length === 7) {
                    onFrequencyMetadataUpdate({
                      ...frequencyMetadata,
                      days: [],
                      weekPattern: 'every_week',
                      occurrences: [],
                    })
                  } else {
                    onFrequencyMetadataUpdate({
                      ...frequencyMetadata,
                      days: DAYS.map(item => item),
                    })
                  }
                }}
              />
            </Box>
          </Box>

          <Box>
            <SectionLabel>{t('repeat.picker.pattern')}</SectionLabel>
            {/* The two labels carry the distinction; the longer explanation
                would double the height of the row to say the same thing. */}
            <RadioGroup
              value={frequencyMetadata?.weekPattern || 'every_week'}
              onChange={event => {
                const newPattern = event.target.value
                onFrequencyMetadataUpdate({
                  ...frequencyMetadata,
                  weekPattern: newPattern,
                  occurrences:
                    newPattern === 'every_week'
                      ? []
                      : frequencyMetadata?.occurrences || [],
                })
              }}
              sx={{ gap: 0.5, '& > div': { p: 0.5 } }}
            >
              {WEEK_PATTERNS.map(value => (
                <FormControl key={value}>
                  <Radio
                    value={value}
                    label={t(`repeat.weekPattern.${value}`)}
                    variant='soft'
                  />
                </FormControl>
              ))}
            </RadioGroup>
          </Box>

          {frequencyMetadata?.weekPattern === 'week_of_month' && (
            <Box>
              <SectionLabel>{t('repeat.picker.occurrences')}</SectionLabel>
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                <List orientation='horizontal' wrap sx={pillListSx}>
                  {DAY_OCCURRENCE_VALUES.map(option => (
                    <ListItem key={option}>
                      <Checkbox
                        checked={
                          frequencyMetadata?.occurrences?.includes(option) ||
                          false
                        }
                        onChange={() => {
                          const currentOccurrences =
                            frequencyMetadata?.occurrences || []
                          const newOccurrences = currentOccurrences.includes(
                            option,
                          )
                            ? currentOccurrences.filter(w => w !== option)
                            : [...currentOccurrences, option]
                          onFrequencyMetadataUpdate({
                            ...frequencyMetadata,
                            occurrences: newOccurrences.sort((a, b) => {
                              if (a === -1) return 1 // Last occurrence goes to end
                              if (b === -1) return -1
                              return a - b
                            }),
                          })
                        }}
                        overlay
                        disableIcon
                        variant='soft'
                        label={t(
                          `repeat.occurrenceShort.${occurrenceKey(option)}`,
                        )}
                      />
                    </ListItem>
                  ))}
                </List>
                <SelectAllButton
                  allSelected={
                    frequencyMetadata?.occurrences?.length ===
                    DAY_OCCURRENCE_VALUES.length
                  }
                  onClick={() => {
                    if (
                      frequencyMetadata?.occurrences?.length ===
                      DAY_OCCURRENCE_VALUES.length
                    ) {
                      onFrequencyMetadataUpdate({
                        ...frequencyMetadata,
                        occurrences: [],
                      })
                    } else {
                      onFrequencyMetadataUpdate({
                        ...frequencyMetadata,
                        occurrences: [...DAY_OCCURRENCE_VALUES],
                      })
                    }
                  }}
                />
              </Box>
            </Box>
          )}

          {timePickerComponent}

          {/* The preview restates the choices above, so it closes the group
              rather than interrupting it. */}
          {frequencyMetadata?.days?.length > 0 && (
            <Typography level='body-sm' sx={{ color: 'primary.plainColor' }}>
              {generateSchedulePreview(frequencyMetadata, fmt.time, t)}
            </Typography>
          )}
        </Box>
      )
    case 'day_of_the_month':
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>
          <Box>
            <SectionLabel>{t('repeat.picker.months')}</SectionLabel>
            <Box sx={{ display: 'flex', flexDirection: 'column' }}>
              <List orientation='horizontal' wrap sx={pillListSx}>
                {MONTHS.map(item => (
                  <ListItem key={item}>
                    <Checkbox
                      checked={frequencyMetadata?.months?.includes(item)}
                      onClick={() => {
                        const newMonthsOfTheYear =
                          frequencyMetadata['months'] || []
                        if (newMonthsOfTheYear.includes(item)) {
                          newMonthsOfTheYear.splice(
                            newMonthsOfTheYear.indexOf(item),
                            1,
                          )
                        } else {
                          newMonthsOfTheYear.push(item)
                        }

                        onFrequencyMetadataUpdate({
                          ...frequencyMetadata,
                          months: newMonthsOfTheYear.sort(),
                        })
                      }}
                      overlay
                      disableIcon
                      variant='soft'
                      label={t(`repeat.monthsShort.${item}`)}
                    />
                  </ListItem>
                ))}
              </List>
              <SelectAllButton
                allSelected={frequencyMetadata?.months?.length === 12}
                onClick={() => {
                  if (frequencyMetadata?.months?.length === 12) {
                    onFrequencyMetadataUpdate({
                      ...frequencyMetadata,
                      months: [],
                    })
                  } else {
                    onFrequencyMetadataUpdate({
                      ...frequencyMetadata,
                      months: MONTHS.map(item => item),
                    })
                  }
                }}
              />
            </Box>
          </Box>

          <Box>
            {/* The label already says "day of month"; the old sentence
                wrapped the input in words that repeated it. */}
            <SectionLabel>{t('repeat.picker.dayOfMonth')}</SectionLabel>
            <NumberInput
              size='sm'
              sx={{ width: 72 }}
              min={1}
              max={31}
              value={frequency}
              onValueChange={onFrequencyUpdate}
            />
          </Box>

          {timePickerComponent}
        </Box>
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
  onFrequencyMetadataUpdate,
  onFrequencyTypeUpdate,
  onFrequencyUpdate,
  onTriggerUpdate,
  selectedThing,
  // Inside the editor the due-date Time field owns time-of-day and syncs it
  // here, so the picker would be a second control for one value. Standalone
  // renders (the landing demo) have no such field and need it.
  showTimePicker,
  viewOnly = false,
}) => {
  const { data: userProfile } = useUserProfile({ enabled: !viewOnly })
  const { showPaywall } = usePaywall()
  const { t } = useTranslation('chores')

  const isRepeating = !['once', 'no_repeat', 'trigger', 'always'].includes(
    frequencyType,
  )
  const isCustom = REPEAT_ON_TYPE.includes(frequencyType)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: GROUP_GAP }}>
      <FormControl>
        <SectionLabel>{t('repeat.picker.scheduleType')}</SectionLabel>
        <Select
          size='sm'
          aria-label={t('repeat.picker.scheduleType')}
          value={
            ['once', 'no_repeat'].includes(frequencyType)
              ? 'once'
              : frequencyType === 'trigger'
                ? 'trigger'
                : frequencyType === 'always'
                  ? 'always'
                  : 'repeat'
          }
          onChange={(_, mode) => {
            if (!mode) return
            if (mode === 'trigger' && !isPlusAccount(userProfile)) {
              showPaywall(PAYWALL_REASON.THING_TRIGGERS)
              return
            }
            onFrequencyTypeUpdate(mode === 'repeat' ? 'daily' : mode)
            if (mode !== 'trigger') onTriggerUpdate(null)
          }}
        >
          <Option value='once'>{t('taskEditor.oneTimeTask')}</Option>
          <Option value='repeat'>{t('taskEditor.repeatingTask')}</Option>
          <Option value='trigger'>{t('taskEditor.triggeredByAThing')}</Option>
          {frequencyType === 'always' && (
            <Option value='always'>{t('taskEditor.alwaysAvailable')}</Option>
          )}
        </Select>
      </FormControl>

      {isRepeating && (
        <>
          <Box>
            <SectionLabel>{t('repeat.picker.frequency')}</SectionLabel>
            <List orientation='horizontal' wrap sx={pillListSx}>
              {FREQUENCY_TYPES_RADIOS.map(item => (
                <ListItem key={item}>
                  <Checkbox
                    checked={
                      item === frequencyType || (item === 'custom' && isCustom)
                    }
                    onClick={() => {
                      if (item === 'custom') {
                        onFrequencyTypeUpdate(REPEAT_ON_TYPE[0])
                        onFrequencyUpdate(1)
                        onFrequencyMetadataUpdate({
                          unit: 'days',
                          time: frequencyMetadata?.time
                            ? frequencyMetadata?.time
                            : moment(
                                moment(new Date()).format('YYYY-MM-DD') +
                                  'T' +
                                  '18:00',
                              ).format(),
                          timezone:
                            Intl.DateTimeFormat().resolvedOptions().timeZone,
                        })

                        return
                      }
                      onFrequencyTypeUpdate(item)
                    }}
                    overlay
                    disableIcon
                    variant='soft'
                    label={t(`repeat.freqType.${item}`)}
                  />
                </ListItem>
              ))}
            </List>
          </Box>

          {FREQUENCY_TYPE_WITH_MESSAGE.includes(frequencyType) && (
            <Typography level='body-sm' sx={{ color: 'text.tertiary' }}>
              {t(`repeat.freqMessage.${frequencyType}`)}
            </Typography>
          )}

          {isCustom && (
            <>
              <Box>
                {/* The string ships with a trailing colon from the old
                    inline-label layout, which the uppercase label drops. */}
                <SectionLabel>
                  {t('repeat.repeatOn').replace(/:\s*$/, '')}
                </SectionLabel>
                <RadioGroup
                  orientation='horizontal'
                  name='repeat-on-type'
                  sx={{
                    // Equal-width segments that share the row, so narrow
                    // widths shrink and wrap labels inside their segment
                    // instead of spilling onto an uneven second line.
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    width: '100%',
                    maxWidth: 480,
                    minHeight: 40,
                    padding: '4px',
                    borderRadius: '12px',
                    bgcolor: 'neutral.softBg',
                    '--RadioGroup-gap': '4px',
                    '--Radio-actionRadius': '8px',
                  }}
                >
                  {REPEAT_ON_TYPE.map(item => (
                    <Radio
                      key={item}
                      color='neutral'
                      checked={item === frequencyType}
                      onClick={() => {
                        if (
                          item === 'day_of_the_month' ||
                          item === 'interval'
                        ) {
                          onFrequencyUpdate(1)
                        }
                        onFrequencyTypeUpdate(item)
                        if (item === 'days_of_the_week') {
                          onFrequencyMetadataUpdate({
                            ...frequencyMetadata,
                            days: [],
                            weekPattern: 'every_week',
                            weekNumbers: [],
                          })
                        } else if (item === 'day_of_the_month') {
                          onFrequencyMetadataUpdate({
                            ...frequencyMetadata,
                            months: [],
                          })
                        } else if (item === 'interval') {
                          onFrequencyMetadataUpdate({
                            ...frequencyMetadata,
                            unit: 'days',
                          })
                        }
                      }}
                      value={item}
                      disableIcon
                      label={t(`repeat.repeatOnType.${item}`)}
                      variant='plain'
                      sx={{
                        px: 1,
                        py: 0.5,
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        lineHeight: 1.25,
                        minWidth: 0,
                      }}
                      slotProps={{
                        action: ({ checked }) => ({
                          sx: {
                            ...(checked && {
                              bgcolor: 'background.surface',
                              boxShadow: 'sm',
                              '&:hover': { bgcolor: 'background.surface' },
                            }),
                          },
                        }),
                      }}
                    />
                  ))}
                </RadioGroup>
              </Box>

              <RepeatOnSections
                frequency={frequency}
                onFrequencyUpdate={onFrequencyUpdate}
                frequencyType={frequencyType}
                onFrequencyTypeUpdate={onFrequencyTypeUpdate}
                frequencyMetadata={frequencyMetadata || {}}
                onFrequencyMetadataUpdate={onFrequencyMetadataUpdate}
                things={allUserThings}
                showTimePicker={showTimePicker ?? viewOnly}
              />
            </>
          )}

          {frequencyError && (
            <FormControl error>
              <FormHelperText>{frequencyError}</FormHelperText>
            </FormControl>
          )}
        </>
      )}

      {frequencyType === 'trigger' && (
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
