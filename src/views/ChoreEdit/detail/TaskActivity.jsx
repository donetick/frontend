import {
  Check,
  EventBusy,
  HourglassEmpty,
  Redo,
  Schedule,
  ThumbDown,
} from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../contexts/LocalizationContext'
import { ChoreHistoryStatus } from '../../../utils/Chores'
import { stripHtml } from '../../../utils/Helpers'

const STATUS = {
  [ChoreHistoryStatus.COMPLETED]: { icon: Check, label: 'completed' },
  [ChoreHistoryStatus.SKIPPED]: { icon: Redo, label: 'skipped' },
  [ChoreHistoryStatus.PENDING_APPROVAL]: {
    icon: HourglassEmpty,
    label: 'pendingApproval',
  },
  [ChoreHistoryStatus.REJECTED]: { icon: ThumbDown, label: 'rejected' },
  [ChoreHistoryStatus.MISSED]: { icon: EventBusy, label: 'missed' },
  [ChoreHistoryStatus.RESCHEDULED]: { icon: Schedule, label: 'rescheduled' },
}

/** The last few things that happened, with the notes people left. */
const TaskActivity = ({ entries, onViewNote, performers }) => {
  const { t } = useTranslation('history')
  const { fmt } = useLocalization()

  return (
    <Box component='ol' sx={{ m: 0, p: 0 }}>
      {entries.map(entry => {
        const { icon: Icon, label } =
          STATUS[entry.status] || STATUS[ChoreHistoryStatus.COMPLETED]
        const person = performers.find(p => p.userId === entry.completedBy)
        const at = entry.performedAt || entry.updatedAt
        const note = stripHtml(entry.notes || '').trim()

        return (
          <Box
            component='li'
            key={entry.id}
            sx={{ display: 'flex', gap: 1.5, listStyle: 'none', py: 0.75 }}
          >
            <Box
              aria-hidden
              sx={{
                color: 'text.secondary',
                display: 'flex',
                flexShrink: 0,
                justifyContent: 'center',
                pt: 0.25,
                width: 28,
              }}
            >
              <Icon sx={{ fontSize: 18 }} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  justifyContent: 'space-between',
                }}
              >
                <Typography level='body-sm' sx={{ color: 'text.primary' }}>
                  {[person?.displayName, t(`status.${label}`)]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
                <Typography
                  component='time'
                  dateTime={at}
                  level='body-sm'
                  title={fmt.dateTime(at)}
                  sx={{ color: 'text.secondary', flexShrink: 0 }}
                >
                  {fmt.relative(at)}
                </Typography>
              </Box>
              {note && (
                <Typography
                  component='button'
                  type='button'
                  level='body-sm'
                  onClick={() => onViewNote(entry.notes)}
                  sx={{
                    bgcolor: 'background.level1',
                    border: 0,
                    borderRadius: 'sm',
                    color: 'text.secondary',
                    cursor: 'pointer',
                    display: 'block',
                    minHeight: 44,
                    mt: 0.5,
                    px: 1.25,
                    py: 0.75,
                    textAlign: 'start',
                    width: '100%',
                  }}
                >
                  <Box
                    component='span'
                    sx={{
                      display: '-webkit-box',
                      overflow: 'hidden',
                      overflowWrap: 'anywhere',
                      WebkitBoxOrient: 'vertical',
                      WebkitLineClamp: 3,
                    }}
                  >
                    {note}
                  </Box>
                </Typography>
              )}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

export default TaskActivity
