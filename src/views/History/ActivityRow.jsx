import { Avatar, Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { resolvePhotoURL } from '../../utils/Helpers'
import ActivityNote from '../components/ActivityNote'
import PendingBadge from '../components/PendingBadge'
import { historyStatus, statusTextSx } from './historyStatus'

/** On a task the name is already known. On Points the member is already known. */
export default function ActivityRow({
  entry,
  onOpen,
  person,
  showDate = false,
  variant = 'history',
}) {
  const { t } = useTranslation('history')
  const { fmt } = useLocalization()
  const { color, icon: Icon, label } = historyStatus(entry)
  const task = variant === 'task'
  const earnings = variant === 'earnings'
  const at = entry.at || entry.performedAt || entry.updatedAt
  const time = task
    ? fmt.relative(at)
    : showDate || earnings
      ? fmt.calendar(at)
      : fmt.time(at)
  return (
    <Box
      component='li'
      sx={{ listStyle: 'none', py: task ? 0.75 : 0.5, minWidth: 0 }}
    >
      <Box
        component={onOpen ? 'button' : 'div'}
        type={onOpen ? 'button' : undefined}
        onClick={onOpen ? () => onOpen(entry) : undefined}
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          width: '100%',
          gap: 1.5,
          textAlign: 'start',
          p: 0,
          ...(onOpen && {
            py: 0.75,
            cursor: 'pointer',
            minHeight: 44,
            border: 0,
            bgcolor: 'transparent',
            borderRadius: 'sm',
            '&:hover': { bgcolor: 'background.level1' },
          }),
        }}
      >
        <Avatar
          aria-hidden
          color={color}
          variant='soft'
          sx={{ flexShrink: 0, width: 24, height: 24, mt: 0.125 }}
        >
          <Icon sx={{ fontSize: 14 }} />
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {!task && (
            <Typography
              level='title-sm'
              sx={{
                fontWeight: 650,
                fontSize: '0.9375rem',
                overflowWrap: 'anywhere',
              }}
            >
              {entry.choreName || t('charts.unknownTask')}
            </Typography>
          )}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              columnGap: 0.75,
              mt: task ? 0 : 0.25,
            }}
          >
            {!earnings && (
              <>
                <Typography level='body-sm' sx={statusTextSx(color)}>
                  {t(`status.${label}`)}
                </Typography>
                {!task && person?.displayName && (
                  <Typography
                    aria-hidden
                    level='body-sm'
                    textColor='text.secondary'
                  >
                    ·
                  </Typography>
                )}
                {person?.displayName && (
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.625,
                      minWidth: 0,
                    }}
                  >
                    {task && (
                      <Avatar
                        alt=''
                        aria-hidden
                        src={resolvePhotoURL(person.image)}
                        sx={{ width: 18, height: 18, fontSize: 10 }}
                      >
                        {person.displayName[0].toUpperCase()}
                      </Avatar>
                    )}
                    <Typography level='body-sm' noWrap>
                      {person.displayName}
                    </Typography>
                  </Box>
                )}
                {!task && (
                  <Typography
                    aria-hidden
                    level='body-sm'
                    textColor='text.secondary'
                  >
                    ·
                  </Typography>
                )}
              </>
            )}
            {time && (
              <Typography
                component='time'
                dateTime={at}
                level='body-sm'
                title={fmt.dateTime(at)}
                sx={{
                  color: 'text.secondary',
                  ...(task && { marginInlineStart: 'auto' }),
                }}
              >
                {time}
              </Typography>
            )}
          </Box>
        </Box>
        {!task && entry.points > 0 && (
          <Typography
            level='title-sm'
            dir='auto'
            sx={{
              flexShrink: 0,
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {t('earned', { count: entry.points })}
          </Typography>
        )}
      </Box>
      {!earnings && entry.notes && (
        <ActivityNote
          value={entry.notes}
          sx={{
            marginInlineStart: '36px',
            mt: task ? 0.5 : 0,
            mb: task ? 0 : 0.75,
          }}
        />
      )}
      {entry.pendingCommands?.length > 0 && (
        <PendingBadge commands={entry.pendingCommands} />
      )}
    </Box>
  )
}

ActivityRow.propTypes = {
  entry: PropTypes.object.isRequired,
  onOpen: PropTypes.func,
  person: PropTypes.object,
  showDate: PropTypes.bool,
  variant: PropTypes.oneOf(['history', 'task', 'earnings']),
}
