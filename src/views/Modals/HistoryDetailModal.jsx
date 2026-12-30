import {
  AccessTime,
  CalendarMonth,
  Check,
  Edit,
  OpenInNew,
  Person,
  Schedule,
  Update,
} from '@mui/icons-material'
import { Avatar, Box, Button, Chip, Divider, Stack, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import ModalActions from '../../components/common/ModalActions'
import { useLocalization } from '../../contexts/LocalizationContext'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import { resolvePhotoURL } from '../../utils/Helpers'
import ActivityNote from '../components/ActivityNote'
import { isBlankRichText } from '../components/richText/richTextValue'
import {
  completionTiming,
  historyStatus,
  statusTextSx,
  timingLabel,
} from '../History/historyStatus'

const DetailRow = ({ children, icon, label, value }) => (
  <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, py: 0.75 }}>
    <Box
      sx={{ color: 'text.tertiary', mt: 0.25, flexShrink: 0, display: 'flex' }}
    >
      {icon}
    </Box>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography level='body-xs' sx={{ color: 'text.tertiary', mb: 0.15 }}>
        {label}
      </Typography>
      {children ?? (
        <Typography
          level='body-sm'
          sx={{ color: 'text.primary', fontWeight: 'md' }}
        >
          {value}
        </Typography>
      )}
    </Box>
  </Box>
)

const TimingBadge = ({ historyEntry }) => {
  const { t } = useTranslation('history')

  if ([0, 5, 6].includes(historyEntry.status)) return null
  const timing = completionTiming(historyEntry)
  if (!timing) return null
  return (
    <Chip
      size='sm'
      variant='soft'
      color={timing.status === 'late' ? 'danger' : 'neutral'}
    >
      {timingLabel(t, timing)}
    </Chip>
  )
}

function HistoryDetailModal({ config }) {
  const { t } = useTranslation('history')
  const { ResponsiveModal } = useResponsiveModal()
  const { fmt } = useLocalization()
  const navigate = useNavigate()

  const entry = config?.entry
  const performers = config?.performers ?? []

  if (!entry) return null

  const { color, icon: StatusIcon, label } = historyStatus(entry)
  const statusLabel = t(`status.${label}`)
  const performer = performers.find(p => p.userId === entry.completedBy)
  const assignedTo = performers.find(p => p.userId === entry.assignedTo)
  const isDifferentAssignee =
    entry.assignedTo && entry.completedBy !== entry.assignedTo

  // updatedAt is only meaningful if it differs from performedAt by more than a minute
  const showUpdatedAt =
    entry.updatedAt &&
    entry.performedAt &&
    Math.abs(moment(entry.updatedAt).diff(entry.performedAt, 'minutes')) > 1

  const formatDuration = seconds => {
    if (!seconds || seconds <= 0) return null
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  return (
    <ResponsiveModal
      open={config?.isOpen}
      onClose={config?.onClose}
      title={entry.choreName || t('detail.title')}
      footer={
        <ModalActions>
          {entry.choreId && (
            <Button
              variant='outlined'
              color='neutral'
              startDecorator={<OpenInNew sx={{ fontSize: 16 }} />}
              onClick={() => {
                config?.onClose?.()
                navigate(`/chores/${entry.choreId}`)
              }}
            >
              {t('detail.openTask')}
            </Button>
          )}
          {config?.onEdit && (
            <Button
              startDecorator={<Edit sx={{ fontSize: 16 }} />}
              onClick={() => config.onEdit(entry)}
            >
              {t('detail.editEntry')}
            </Button>
          )}
        </ModalActions>
      }
    >
      {/* Status header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          mb: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Avatar size='sm' color={color} variant='soft'>
            <StatusIcon />
          </Avatar>
          <Typography level='title-md' fontWeight='lg' sx={statusTextSx(color)}>
            {statusLabel}
          </Typography>
        </Box>
        <TimingBadge historyEntry={entry} />
      </Box>

      <Divider sx={{ mb: 1.5 }} />

      <Stack spacing={0}>
        {/* Who performed it */}
        {performer && (
          <DetailRow
            icon={<Check sx={{ fontSize: 16 }} />}
            label={t('detail.performedBy')}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Avatar
                src={resolvePhotoURL(performer.image)}
                alt={performer.displayName}
                size='sm'
                sx={{ width: 20, height: 20 }}
              />
              <Typography level='body-sm' fontWeight='md'>
                {performer.displayName}
              </Typography>
            </Box>
          </DetailRow>
        )}

        {/* Assigned to (only if different) */}
        {isDifferentAssignee && assignedTo && (
          <DetailRow
            icon={<Person sx={{ fontSize: 16 }} />}
            label={t('detail.assignedTo')}
            value={assignedTo.displayName}
          />
        )}

        <Divider />

        {/* Performed at */}
        {entry.performedAt && (
          <DetailRow
            icon={<AccessTime sx={{ fontSize: 16 }} />}
            label={
              entry.status === 1 ? t('edit.completedDate') : t('detail.when')
            }
            value={fmt.dateTime(entry.performedAt)}
          />
        )}

        {/* Due date */}
        {entry.dueDate && (
          <DetailRow
            icon={<CalendarMonth sx={{ fontSize: 16 }} />}
            label={
              entry.status === 6 ? t('detail.previousDue') : t('chores:dueDate')
            }
            value={fmt.dateTime(entry.dueDate)}
          />
        )}

        {/* Last updated (only if meaningfully different from performedAt) */}
        {showUpdatedAt && (
          <DetailRow
            icon={<Update sx={{ fontSize: 16 }} />}
            label={t('detail.lastUpdated')}
            value={fmt.dateTime(entry.updatedAt)}
          />
        )}

        {/* Duration */}
        {entry.duration > 0 && (
          <DetailRow
            icon={<Schedule sx={{ fontSize: 16 }} />}
            label={t('detail.duration')}
            value={formatDuration(entry.duration)}
          />
        )}

        {/* Points */}
        {entry.points > 0 && (
          <DetailRow
            icon={<Typography sx={{ fontSize: 14 }}>★</Typography>}
            label={t('detail.pointsEarned')}
            value={t('detail.points', { count: entry.points })}
          />
        )}

        {/* Notes */}
        {!isBlankRichText(entry.notes) && (
          <>
            <Divider />
            <Box sx={{ pt: 1 }}>
              <Typography
                level='body-xs'
                sx={{ color: 'text.tertiary', mb: 0.5 }}
              >
                {entry.status === 2 || entry.status === 4
                  ? t('detail.reason')
                  : t('detail.notes')}
              </Typography>
              <ActivityNote key={entry.id} value={entry.notes} />
            </Box>
          </>
        )}
      </Stack>
    </ResponsiveModal>
  )
}

HistoryDetailModal.propTypes = { config: PropTypes.object.isRequired }
TimingBadge.propTypes = { historyEntry: PropTypes.object.isRequired }
DetailRow.propTypes = {
  children: PropTypes.node,
  icon: PropTypes.node,
  label: PropTypes.string,
  value: PropTypes.node,
}

export default HistoryDetailModal
