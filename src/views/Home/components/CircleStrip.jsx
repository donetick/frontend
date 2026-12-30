import { Check } from '@mui/icons-material'
import { Avatar, Box, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useAwayPeriods } from '../../../queries/AwayQueries'
import { resolvePhotoURL } from '../../../utils/Helpers'

const CircleStrip = ({ members }) => {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const { awayNow } = useAwayPeriods()

  return (
    <Box
      sx={{
        display: 'flex',
        gap: 0.5,
        overflowX: 'auto',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {members.map(member => {
        const away = Boolean(awayNow(member.userId))
        const total = member.done + member.open
        const finished = !away && total > 0 && !member.open
        const overdue = !away && member.late > 0
        const progress =
          !away &&
          total > 0 &&
          t('home.circle.progress', { done: member.done, total })
        let label = t('home.circle.open', { count: member.open })
        if (away) label = t('away.title')
        else if (overdue) label = t('home.circle.late', { count: member.late })
        else if (finished) label = t('home.circle.allDone')
        else if (!total) label = t('home.circle.nothingDue')

        return (
          <Sheet
            key={member.userId}
            component='button'
            type='button'
            variant='plain'
            color='neutral'
            onClick={() =>
              navigate(`/chores?filterId=assignedTo:${member.userId}`)
            }
            aria-label={[member.displayName, label, progress]
              .filter(Boolean)
              .join(', ')}
            sx={{
              alignItems: 'center',
              bgcolor: 'transparent',
              border: 'none',
              borderRadius: 'lg',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
              font: 'inherit',
              px: 0.5,
              py: 0.75,
              minWidth: 80,
              maxWidth: 108,
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.solidBg',
                outlineOffset: -2,
              },
            }}
          >
            <Box
              aria-hidden='true'
              sx={{
                position: 'relative',
                display: 'grid',
                placeItems: 'center',
                width: 52,
                height: 52,
                mb: 0.75,
              }}
            >
              {!away && total > 0 && (
                <Box
                  component='svg'
                  viewBox='0 0 52 52'
                  sx={{ position: 'absolute', inset: 0, width: 52, height: 52 }}
                >
                  <circle
                    cx='26'
                    cy='26'
                    r='24'
                    fill='none'
                    strokeWidth='4'
                    stroke='var(--joy-palette-neutral-outlinedBorder)'
                  />
                  {member.done > 0 && (
                    <circle
                      cx='26'
                      cy='26'
                      r='24'
                      fill='none'
                      strokeWidth='4'
                      stroke={
                        finished
                          ? 'var(--joy-palette-success-solidBg)'
                          : 'var(--joy-palette-primary-solidBg)'
                      }
                      pathLength='100'
                      strokeDasharray={`${(100 * member.done) / total} 100`}
                      transform='rotate(-90 26 26)'
                    />
                  )}
                </Box>
              )}
              <Avatar
                src={resolvePhotoURL(member.image)}
                alt=''
                sx={{
                  '--Avatar-size': '38px',
                  fontSize: 15,
                  bgcolor: 'background.level2',
                  color: 'text.secondary',
                  opacity: away ? 0.55 : 1,
                }}
              >
                {member.displayName.charAt(0).toUpperCase()}
              </Avatar>
              {(finished || overdue) && (
                <Box
                  sx={{
                    position: 'absolute',
                    insetInlineEnd: -2,
                    bottom: -1,
                    borderRadius: '999px',
                    border: '2px solid',
                    borderColor: 'background.surface',
                    display: 'grid',
                    placeItems: 'center',
                    minWidth: 20,
                    height: 20,
                    bgcolor: finished ? 'success.solidBg' : 'danger.solidBg',
                    color: finished
                      ? 'success.solidColor'
                      : 'danger.solidColor',
                    fontSize: 12,
                    fontWeight: 800,
                  }}
                >
                  {finished ? <Check sx={{ fontSize: 14 }} /> : '!'}
                </Box>
              )}
            </Box>
            <Typography
              level='body-xs'
              fontWeight={600}
              noWrap
              textColor='text.primary'
              sx={{ maxWidth: '100%' }}
            >
              {member.displayName}
            </Typography>
            <Typography
              level='body-xs'
              noWrap
              textColor={overdue ? 'danger.softColor' : 'text.secondary'}
              sx={{ maxWidth: '100%', fontVariantNumeric: 'tabular-nums' }}
            >
              {label}
            </Typography>
          </Sheet>
        )
      })}
    </Box>
  )
}

CircleStrip.propTypes = {
  members: PropTypes.array.isRequired,
}

export default CircleStrip
