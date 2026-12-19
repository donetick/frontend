import {
  AccessTime,
  Check,
  HourglassEmpty,
  Redo,
  RunningWithErrors,
  Schedule,
  ThumbDown,
} from '@mui/icons-material'
import { Avatar, Box, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../contexts/LocalizationContext'
import { ChoreHistoryStatus } from '../../../utils/Chores'
import { resolvePhotoURL, stripHtml } from '../../../utils/Helpers'

// Same colors and icons as the history screen's cards.
const STATUS = {
  0: { color: 'primary', icon: AccessTime, label: 'inProgress' },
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

/** The last few things that happened, with the notes people left. */
const TaskActivity = ({ entries, onViewNote, performers }) => {
  const { t } = useTranslation('history')
  const { fmt } = useLocalization()

  return (
    <Box component='ol' sx={{ m: 0, p: 0 }}>
      {entries.map(entry => {
        const {
          color,
          icon: Icon,
          label,
        } = STATUS[entry.status] || STATUS[ChoreHistoryStatus.COMPLETED]
        const person = performers.find(p => p.userId === entry.completedBy)
        const at = entry.performedAt || entry.updatedAt
        const note = stripHtml(entry.notes || '').trim()

        return (
          <Box
            component='li'
            key={entry.id}
            sx={{ display: 'flex', gap: 1.5, listStyle: 'none', py: 0.75 }}
          >
            <Avatar
              aria-hidden
              size='sm'
              color={color}
              variant='soft'
              sx={{ flexShrink: 0, height: 24, mt: 0.125, width: 24 }}
            >
              <Icon sx={{ fontSize: 14 }} />
            </Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Box
                sx={{
                  display: 'flex',
                  gap: 1,
                  justifyContent: 'space-between',
                }}
              >
                <Box
                  sx={{
                    alignItems: 'center',
                    columnGap: 1,
                    display: 'flex',
                    flexWrap: 'wrap',
                    minWidth: 0,
                  }}
                >
                  <Typography
                    level='body-sm'
                    sx={{ color: `${color}.plainColor`, fontWeight: 'lg' }}
                  >
                    {t(`status.${label}`)}
                  </Typography>
                  {person?.displayName && (
                    <Box
                      sx={{
                        alignItems: 'center',
                        display: 'flex',
                        gap: 0.625,
                        minWidth: 0,
                      }}
                    >
                      <Avatar
                        alt=''
                        aria-hidden
                        src={resolvePhotoURL(person.image) || undefined}
                        sx={{ fontSize: 10, height: 18, width: 18 }}
                      >
                        {person.displayName[0].toUpperCase()}
                      </Avatar>
                      <Typography
                        level='body-sm'
                        noWrap
                        sx={{ color: 'text.primary' }}
                      >
                        {person.displayName}
                      </Typography>
                    </Box>
                  )}
                </Box>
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
