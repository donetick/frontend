import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import { dayKey } from './calendarUtils'

const MAX_DOTS = 3

/** One day in the month grid or week strip: its number, and dots for tasks. */
const CalendarDayCell = ({
  count,
  day,
  disabled = false,
  inMonth = true,
  isSelected,
  isTabStop = isSelected,
  onPick,
  today,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const isToday = day.isSame(today, 'day')
  const isOverdue = count > 0 && day.isBefore(today, 'day')
  const label = [
    day.format('dddd, LL'),
    isToday ? t('common:calendar.today') : null,
    count > 0
      ? isOverdue
        ? t('calendarView.overdueCount', { count })
        : t('calendarView.taskCount', { count })
      : null,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <Box
      component='button'
      type='button'
      data-day={dayKey(day)}
      aria-label={label}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      disabled={disabled}
      tabIndex={isTabStop ? 0 : -1}
      onClick={onPick}
      sx={{
        alignItems: 'center',
        appearance: 'none',
        background: 'none',
        border: 0,
        borderRadius: 'md',
        color: inMonth ? 'text.primary' : 'text.tertiary',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        font: 'inherit',
        gap: '3px',
        justifyContent: 'center',
        minHeight: 48,
        p: 0,
        transition: 'background-color 150ms ease-out',
        '&:hover': { bgcolor: 'neutral.plainHoverBg' },
        '&:disabled': {
          bgcolor: 'transparent',
          color: 'neutral.plainDisabledColor',
          cursor: 'default',
        },
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'focusVisible',
          outlineOffset: -2,
        },
        '@media (prefers-reduced-motion: reduce)': {
          transition: 'none',
        },
      }}
    >
      <Box
        component='span'
        sx={{
          alignItems: 'center',
          borderRadius: '50%',
          display: 'flex',
          fontSize: 'sm',
          fontVariantNumeric: 'tabular-nums',
          fontWeight: isToday || isSelected ? 'lg' : 'md',
          height: 30,
          justifyContent: 'center',
          width: 30,
          ...(isSelected
            ? { bgcolor: 'primary.solidBg', color: 'primary.solidColor' }
            : isToday
              ? { color: 'primary.plainColor' }
              : !inMonth && { opacity: 0.7 }),
          ...(isToday &&
            !isSelected && { boxShadow: 'inset 0 0 0 1.5px currentColor' }),
        }}
      >
        {day.date()}
      </Box>
      <Box
        component='span'
        aria-hidden
        sx={{
          alignItems: 'center',
          color: isOverdue ? 'danger.500' : 'neutral.400',
          display: 'flex',
          gap: '3px',
          height: 6,
          opacity: inMonth ? 1 : 0.6,
        }}
      >
        {Array.from({ length: Math.min(count, MAX_DOTS) }, (_, i) => (
          <Box
            key={i}
            component='span'
            sx={{
              bgcolor: 'currentColor',
              borderRadius: '50%',
              height: 5,
              width: 5,
            }}
          />
        ))}
      </Box>
    </Box>
  )
}

CalendarDayCell.propTypes = {
  count: PropTypes.number.isRequired,
  day: PropTypes.object.isRequired,
  disabled: PropTypes.bool,
  inMonth: PropTypes.bool,
  isSelected: PropTypes.bool.isRequired,
  isTabStop: PropTypes.bool,
  onPick: PropTypes.func.isRequired,
  today: PropTypes.object.isRequired,
}

/** Single-letter weekday names over a seven-column grid. */
export const WeekdayHeader = ({ weekdays }) => (
  <Box
    aria-hidden
    sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', mb: 0.5 }}
  >
    {weekdays.map(day => (
      <Typography
        key={day.long}
        level='body-xs'
        sx={{ color: 'text.tertiary', fontWeight: 'md', textAlign: 'center' }}
      >
        {day.short}
      </Typography>
    ))}
  </Box>
)

WeekdayHeader.propTypes = {
  weekdays: PropTypes.array.isRequired,
}

export default CalendarDayCell
