import moment from 'moment'

// The only frequencyTypes the backend actually overlays a time-of-day onto
// (see dt-core internal/chore/scheduler.go). daily/weekly/monthly/yearly
// never read `frequencyMetadata.time` — they just preserve whatever time the
// existing due date already has.
export const TIME_OVERLAY_TYPES = [
  'interval',
  'days_of_the_week',
  'day_of_the_month',
]

// Top-level "Schedule Type" choices.
export const SCHEDULE_TYPES = ['once', 'repeat', 'always', 'trigger']

// The Cadence radio shown when Schedule Type is "repeat". `custom` and
// `always` are gone — `always` moved to SCHEDULE_TYPES, `custom` dissolved
// into each cadence's own inline Pattern.
export const CADENCES = ['daily', 'weekly', 'monthly', 'yearly', 'adaptive']

// First entry of each is the "anchor to the due date, no customization"
// default — distinct per cadence since "same day each week" and "same day
// each month" need different copy.
export const WEEKLY_PATTERNS = [
  'same_day_week',
  'every_n_weeks',
  'specific_weekdays',
]
export const MONTHLY_PATTERNS = [
  'same_day_month',
  'every_n_months',
  'day_of_month',
  'nth_weekday',
]

const UNIT_BY_CADENCE = {
  daily: 'days',
  weekly: 'weeks',
  monthly: 'months',
  yearly: 'years',
}

export const deriveScheduleUiState = (frequencyType, frequencyMetadata) => {
  if (
    frequencyType === 'once' ||
    frequencyType === 'no_repeat' ||
    !frequencyType
  ) {
    return { scheduleType: 'once', cadence: null, pattern: null }
  }
  if (frequencyType === 'trigger') {
    return { scheduleType: 'trigger', cadence: null, pattern: null }
  }
  if (frequencyType === 'always') {
    return { scheduleType: 'always', cadence: null, pattern: null }
  }

  if (frequencyType === 'daily') {
    return { scheduleType: 'repeat', cadence: 'daily', pattern: null }
  }
  if (frequencyType === 'weekly') {
    return {
      scheduleType: 'repeat',
      cadence: 'weekly',
      pattern: 'same_day_week',
    }
  }
  if (frequencyType === 'monthly') {
    return {
      scheduleType: 'repeat',
      cadence: 'monthly',
      pattern: 'same_day_month',
    }
  }
  if (frequencyType === 'yearly') {
    return { scheduleType: 'repeat', cadence: 'yearly', pattern: null }
  }
  if (frequencyType === 'adaptive') {
    return { scheduleType: 'repeat', cadence: 'adaptive', pattern: null }
  }

  if (frequencyType === 'interval') {
    const unit = frequencyMetadata?.unit
    const cadence = {
      days: 'daily',
      weeks: 'weekly',
      months: 'monthly',
      years: 'yearly',
    }[unit]
    if (!cadence)
      return { scheduleType: 'repeat', cadence: 'daily', pattern: null }
    const pattern =
      cadence === 'weekly'
        ? 'every_n_weeks'
        : cadence === 'monthly'
          ? 'every_n_months'
          : null
    return { scheduleType: 'repeat', cadence, pattern }
  }

  if (frequencyType === 'days_of_the_week') {
    if (frequencyMetadata?.weekPattern === 'week_of_month') {
      return {
        scheduleType: 'repeat',
        cadence: 'monthly',
        pattern: 'nth_weekday',
      }
    }
    return {
      scheduleType: 'repeat',
      cadence: 'weekly',
      pattern: 'specific_weekdays',
    }
  }

  if (frequencyType === 'day_of_the_month') {
    return {
      scheduleType: 'repeat',
      cadence: 'monthly',
      pattern: 'day_of_month',
    }
  }

  return { scheduleType: 'repeat', cadence: 'daily', pattern: null }
}

// Forward transition: given the cadence/pattern the user just picked, produce
// the (frequencyType, frequency, frequencyMetadata) tuple to save. Metadata
// fields not relevant to the new combination are preserved rather than
// cleared, since the backend only reads them when frequencyType matches —
// stale leftovers are harmless and preserving them avoids losing the user's
// picks if they switch back and forth.
export const applyCadencePattern = ({
  cadence,
  pattern,
  previousMetadata = {},
}) => {
  const metadata = { ...previousMetadata }

  switch (cadence) {
    case 'daily':
      return {
        frequencyType: 'daily',
        frequency: 1,
        frequencyMetadata: metadata,
      }
    case 'yearly':
      return {
        frequencyType: 'yearly',
        frequency: 1,
        frequencyMetadata: metadata,
      }
    case 'adaptive':
      return {
        frequencyType: 'adaptive',
        frequency: 1,
        frequencyMetadata: metadata,
      }
    case 'weekly':
      switch (pattern) {
        case 'every_n_weeks':
          return {
            frequencyType: 'interval',
            frequency: 1,
            frequencyMetadata: { ...metadata, unit: 'weeks' },
          }
        case 'specific_weekdays':
          return {
            frequencyType: 'days_of_the_week',
            frequency: 1,
            frequencyMetadata: { ...metadata, weekPattern: 'every_week' },
          }
        default:
          return {
            frequencyType: 'weekly',
            frequency: 1,
            frequencyMetadata: metadata,
          }
      }
    case 'monthly':
      switch (pattern) {
        case 'every_n_months':
          return {
            frequencyType: 'interval',
            frequency: 1,
            frequencyMetadata: { ...metadata, unit: 'months' },
          }
        case 'day_of_month':
          return {
            frequencyType: 'day_of_the_month',
            frequency: 1,
            frequencyMetadata: metadata,
          }
        case 'nth_weekday':
          return {
            frequencyType: 'days_of_the_week',
            frequency: 1,
            frequencyMetadata: { ...metadata, weekPattern: 'week_of_month' },
          }
        default:
          return {
            frequencyType: 'monthly',
            frequency: 1,
            frequencyMetadata: metadata,
          }
      }
    default:
      return {
        frequencyType: 'daily',
        frequency: 1,
        frequencyMetadata: metadata,
      }
  }
}

// "Every N ___" fields on Daily/Weekly/Monthly/Yearly all collapse to N=1 →
// the plain literal, N>1 → interval + the matching unit.
export const applyEveryNChange = (cadence, count) => {
  const unit = UNIT_BY_CADENCE[cadence]
  if (count <= 1) {
    return applyCadencePattern({ cadence, pattern: null, previousMetadata: {} })
  }
  return {
    frequencyType: 'interval',
    frequency: count,
    frequencyMetadata: { unit },
  }
}

// Collapses the two time fields (frequencyMetadata.time vs the due date's own
// time) into one: the chosen due-date time is the only time a user ever
// edits, and it's copied onto metadata.time whenever the frequencyType
// actually reads it.
export const applyDueTimeToMetadata = (
  frequencyType,
  frequencyMetadata,
  isoDateTime,
) => {
  if (!TIME_OVERLAY_TYPES.includes(frequencyType) || !isoDateTime)
    return frequencyMetadata
  return {
    ...frequencyMetadata,
    time: moment(isoDateTime).format(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}
