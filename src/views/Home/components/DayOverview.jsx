import { Box, LinearProgress, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

const DayOverview = ({ completed, dueToday, member, overdue, reviews }) => {
  const { t } = useTranslation('common')
  const params = new URLSearchParams({ days: 1, status: 'completed' })
  if (member) params.set('member', member)
  const total = completed + dueToday + overdue
  const headline = overdue
    ? t('home.verdict.late.title', { count: overdue })
    : reviews
      ? t('home.day.pending', { count: reviews })
      : dueToday
        ? t('home.verdict.today.title', { count: dueToday })
        : t('home.verdict.clear.title')

  return (
    <Box>
      <Box
        aria-live='polite'
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          columnGap: 1,
        }}
      >
        <Typography
          level='h2'
          sx={{
            fontSize: 'clamp(1.35rem, 5vw, 1.65rem)',
            letterSpacing: '-0.025em',
          }}
        >
          {headline}
        </Typography>
        {completed > 0 && (
          <Typography
            component={Link}
            to={`/activities?${params}`}
            level='body-xs'
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 44,
              my: -1.25,
              color: 'primary.softColor',
              fontWeight: 550,
              textDecoration: 'none',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            {t('home.day.done', { count: completed })}
          </Typography>
        )}
      </Box>
      {completed > 0 && (
        <LinearProgress
          determinate
          value={(100 * completed) / total}
          aria-label={t('home.day.progress')}
          aria-valuetext={t('home.circle.progress', { done: completed, total })}
          sx={{
            mt: 1.25,
            '--LinearProgress-thickness': '6px',
            '@media (prefers-reduced-motion: reduce)': {
              '&::before': { transition: 'none' },
            },
          }}
        />
      )}
    </Box>
  )
}

DayOverview.propTypes = {
  completed: PropTypes.number,
  member: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  dueToday: PropTypes.number.isRequired,
  overdue: PropTypes.number.isRequired,
  reviews: PropTypes.number.isRequired,
}

export default DayOverview
