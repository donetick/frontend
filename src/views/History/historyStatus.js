import {
  AccessTime,
  Check,
  HourglassEmpty,
  Redo,
  RunningWithErrors,
  Schedule,
  ThumbDown,
} from '@mui/icons-material'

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
