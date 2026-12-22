import { MoreVert } from '@mui/icons-material'
import { Avatar, Box, IconButton, Typography } from '@mui/joy'
import moment from 'moment'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { ChoreHistoryStatus } from '../../utils/Chores'
import { resolvePhotoURL, stripHtml } from '../../utils/Helpers'
import PendingBadge from '../components/PendingBadge'
import { HISTORY_STATUS } from './historyStatus'

const formatTime = seconds => {
  if (typeof seconds !== 'number' || isNaN(seconds) || seconds < 0) return null
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

/**
 * One entry in a task's history: what happened, who did it, and a quiet line
 * with the rest. Looks like the task page's activity list, with the exact date
 * and the row's actions added.
 */
const HistoryCard = ({
  actionsOpen = false,
  historyEntry,
  onToggleActions,
  onViewDetails,
  onViewNote,
  pendingCommands,
  performers,
}) => {
  const { t } = useTranslation(['history', 'chores'])
  const { fmt } = useLocalization()
  const performer = performers.find(p => p.userId === historyEntry.completedBy)
  const assignedTo = performers.find(p => p.userId === historyEntry.assignedTo)
  const {
    color,
    icon: StatusIcon,
    label,
  } = HISTORY_STATUS[historyEntry.status] ||
  HISTORY_STATUS[ChoreHistoryStatus.COMPLETED]
  const statusText =
    historyEntry.status === ChoreHistoryStatus.RESCHEDULED &&
    !historyEntry.dueDate
      ? t('status.scheduled')
      : t(`status.${label}`)

  const getTimingLine = () => {
    const { dueDate, performedAt, status } = historyEntry
    if (!dueDate) return null

    if (status === 6 || status === 5) {
      return t('card.wasDue', { date: fmt.date(dueDate) })
    }
    if ((status === 1 || status === 2 || status === 0) && performedAt) {
      const diffHours = moment(performedAt).diff(dueDate, 'hours')
      const abs = Math.abs(diffHours)
      if (abs <= 6) return null // close enough to count as on time
      const early = diffHours < 0
      if (abs >= 48) {
        const days = Math.floor(abs / 24)
        return early
          ? t('card.daysBeforeDue', { count: days })
          : t('card.daysAfterDue', { count: days })
      }
      return early
        ? t('card.hoursBeforeDue', { count: abs })
        : t('card.hoursAfterDue', { count: abs })
    }
    return null
  }

  const note = stripHtml(historyEntry.notes || '').trim()
  const facts = [
    fmt.dateTime(historyEntry.performedAt || historyEntry.updatedAt),
    getTimingLine(),
    historyEntry.completedBy !== historyEntry.assignedTo && assignedTo
      ? t('card.assignedTo', { name: assignedTo.displayName })
      : null,
    historyEntry.duration > 0
      ? `⏱\u00a0${formatTime(historyEntry.duration)}`
      : null,
    historyEntry.points > 0
      ? t('card.points', { count: historyEntry.points })
      : null,
  ].filter(Boolean)

  return (
    <Box
      sx={{
        // Opaque, so the swipe actions stay hidden behind it.
        bgcolor: 'background.body',
        display: 'flex',
        minWidth: '100%',
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          component={onViewDetails ? 'button' : 'div'}
          type={onViewDetails ? 'button' : undefined}
          onClick={onViewDetails}
          sx={{
            bgcolor: 'transparent',
            border: 0,
            color: 'inherit',
            display: 'flex',
            font: 'inherit',
            gap: 1.5,
            minHeight: 52,
            paddingInlineEnd: 1,
            paddingInlineStart: 2,
            py: 1,
            textAlign: 'start',
            width: '100%',
            ...(onViewDetails && {
              cursor: 'pointer',
              '&:hover': { bgcolor: 'background.level1' },
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.500',
                // The swipe row clips anything drawn outside it.
                outlineOffset: '-2px',
              },
            }),
          }}
        >
          <Avatar
            aria-hidden
            color={color}
            variant='soft'
            sx={{ flexShrink: 0, height: 24, width: 24 }}
          >
            <StatusIcon sx={{ fontSize: 14 }} />
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box
              sx={{
                alignItems: 'center',
                columnGap: 1,
                display: 'flex',
                flexWrap: 'wrap',
              }}
            >
              <Typography
                level='body-sm'
                sx={{ color: `${color}.plainColor`, fontWeight: 'lg' }}
              >
                {statusText}
              </Typography>
              {performer?.displayName && (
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
                    src={resolvePhotoURL(performer.image) || undefined}
                    sx={{ fontSize: 10, height: 18, width: 18 }}
                  >
                    {performer.displayName[0].toUpperCase()}
                  </Avatar>
                  <Typography
                    level='body-sm'
                    noWrap
                    sx={{ color: 'text.primary' }}
                  >
                    {performer.displayName}
                  </Typography>
                </Box>
              )}
            </Box>
            <Typography
              level='body-sm'
              sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}
            >
              {facts.join(' · ')}
            </Typography>
          </Box>
        </Box>

        {note && (
          <Typography
            component={onViewNote ? 'button' : 'div'}
            type={onViewNote ? 'button' : undefined}
            level='body-sm'
            onClick={
              onViewNote ? () => onViewNote(historyEntry.notes) : undefined
            }
            sx={{
              bgcolor: 'background.level1',
              border: 0,
              borderRadius: 'sm',
              color: 'text.secondary',
              cursor: onViewNote ? 'pointer' : undefined,
              display: 'block',
              mb: 1,
              minHeight: 44,
              // Under the text: 16px edge + 24px icon + 12px gap.
              marginInlineStart: '52px',
              px: 1.25,
              py: 0.75,
              textAlign: 'start',
              width: 'calc(100% - 60px)',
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

      <Box
        sx={{
          alignItems: 'center',
          alignSelf: 'flex-start',
          display: 'flex',
          flexShrink: 0,
          minHeight: 52,
          paddingInlineEnd: 0.5,
        }}
      >
        {pendingCommands?.length > 0 && (
          <PendingBadge commands={pendingCommands} />
        )}
        {onToggleActions && (
          <IconButton
            aria-label={t('chores:swipeActionsLabel')}
            aria-expanded={actionsOpen}
            color='neutral'
            variant='plain'
            size='sm'
            onClick={onToggleActions}
          >
            <MoreVert sx={{ fontSize: 18 }} />
          </IconButton>
        )}
      </Box>
    </Box>
  )
}

export default HistoryCard
