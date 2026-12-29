import {
  AccessTime,
  Check,
  HourglassEmpty,
  Redo,
  RunningWithErrors,
  Schedule,
  ThumbDown,
} from '@mui/icons-material'
import moment from 'moment'

import { ChoreHistoryStatus } from '../../utils/Chores'

// Same colors and icons as the history screen's cards. `label` is a key under
// `history:status`.
export const HISTORY_STATUS = {
  [ChoreHistoryStatus.STARTED]: {
    color: 'primary',
    icon: AccessTime,
    label: 'inProgress',
  },
  [ChoreHistoryStatus.COMPLETED]: {
    color: 'success',
    icon: Check,
    label: 'completed',
  },
  [ChoreHistoryStatus.SKIPPED]: {
    color: 'warning',
    icon: Redo,
    label: 'skipped',
  },
  [ChoreHistoryStatus.PENDING_APPROVAL]: {
    color: 'neutral',
    icon: HourglassEmpty,
    label: 'pendingApproval',
  },
  [ChoreHistoryStatus.REJECTED]: {
    color: 'danger',
    icon: ThumbDown,
    label: 'rejected',
  },
  [ChoreHistoryStatus.MISSED]: {
    color: 'danger',
    icon: RunningWithErrors,
    label: 'missed',
  },
  [ChoreHistoryStatus.RESCHEDULED]: {
    color: 'warning',
    icon: Schedule,
    label: 'rescheduled',
  },
}

export const historyStatus = entry => {
  if (
    Number(entry.status) === ChoreHistoryStatus.RESCHEDULED &&
    !entry.dueDate
  ) {
    return {
      ...HISTORY_STATUS[ChoreHistoryStatus.RESCHEDULED],
      label: 'scheduled',
    }
  }
  return (
    HISTORY_STATUS[entry.status] ?? HISTORY_STATUS[ChoreHistoryStatus.COMPLETED]
  )
}

// The light theme's green and amber shades are too bright for small type.
export const statusTextSx = color => ({
  color: 'text.primary',
  fontWeight: 'lg',
  '[data-joy-color-scheme="light"] &': {
    color: {
      success: '#14694e',
      warning: '#80530d',
      danger: 'danger.700',
      primary: 'primary.800',
    }[color],
  },
  '[data-joy-color-scheme="dark"] &': { color: `${color}.plainColor` },
})

// Keep the six-hour grace period consistent in the timeline, details and breakdown.
export function completionTiming({ dueDate, performedAt }) {
  if (!dueDate || !performedAt) return null
  const hours = (Date.parse(performedAt) - Date.parse(dueDate)) / 3600000
  if (!Number.isFinite(hours)) return null
  return {
    hours,
    status: Math.abs(hours) <= 6 ? 'onTime' : hours < 0 ? 'early' : 'late',
  }
}

export function timingLabel(t, { hours, status }) {
  if (status === 'onTime') return t('badge.onTime')
  const abs = Math.abs(hours)
  if (abs >= 48) {
    return t(hours < 0 ? 'card.daysBeforeDue' : 'card.daysAfterDue', {
      count: Math.floor(abs / 24),
    })
  }
  return t(hours < 0 ? 'card.hoursBeforeDue' : 'card.hoursAfterDue', {
    count: Math.floor(abs),
  })
}

// Home and History count the same confirmed completions in local time.
export const isCompletedOnDay = (entry, day) =>
  Number(entry.status) === ChoreHistoryStatus.COMPLETED &&
  !entry.pending &&
  entry.completedBy &&
  entry.performedAt &&
  moment(entry.performedAt).isSame(day, 'day')
