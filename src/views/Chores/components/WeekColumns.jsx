import { Add } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

const COLUMN_MIN = 240

const shortDate = day =>
  day.toDate().toLocaleDateString(moment.locale(), {
    day: 'numeric',
    month: 'short',
  })

const Column = ({ children, count, isToday, label, sublabel, tone }) => (
  <Box
    component='section'
    aria-label={sublabel ? `${label}, ${sublabel}` : label}
    data-today={isToday || undefined}
    sx={{
      display: 'flex',
      flex: `1 0 ${COLUMN_MIN}px`,
      flexDirection: 'column',
      maxWidth: 360,
      minWidth: COLUMN_MIN,
    }}
  >
    <Box
      sx={{
        alignItems: 'baseline',
        borderBottom: isToday ? '2px solid' : '1px solid',
        borderColor: isToday ? 'primary.plainColor' : 'divider',
        display: 'flex',
        gap: 1,
        mb: 0.5,
        // Today's thicker rule must not push its tasks down a pixel.
        pb: isToday ? '7px' : 1,
      }}
    >
      <Typography
        component='h3'
        level='title-sm'
        textColor={tone}
        sx={{ textTransform: 'capitalize' }}
      >
        {label}
      </Typography>
      {sublabel && (
        <Typography level='body-sm' textColor='text.tertiary'>
          {sublabel}
        </Typography>
      )}
      {count > 0 && (
        <Typography
          level='body-xs'
          textColor='text.tertiary'
          sx={{ fontVariantNumeric: 'tabular-nums', ms: 'auto' }}
        >
          {count}
        </Typography>
      )}
    </Box>
    {children}
  </Box>
)

Column.propTypes = {
  children: PropTypes.node,
  count: PropTypes.number,
  isToday: PropTypes.bool,
  label: PropTypes.string.isRequired,
  sublabel: PropTypes.string,
  tone: PropTypes.string,
}

/**
 * The week as a planner: one column per day, side by side, the way
 * Todoist's and most calendars' week boards read. Overdue work from before
 * the week gets its own leading column instead of hiding in a past day.
 */
const WeekColumns = ({
  choresByDay,
  days,
  onAddTask,
  overdue,
  renderTasks,
  today,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const rowRef = useRef(null)
  const weekKey = days[0].format('YYYY-MM-DD')

  // When the week doesn't fit, start at today rather than at a day that has
  // already gone. Physical deltas keep this right in RTL too.
  useEffect(() => {
    const row = rowRef.current
    const target = row?.querySelector('[data-today]')
    if (!row || !target) return
    const rowBox = row.getBoundingClientRect()
    const box = target.getBoundingClientRect()
    if (box.left >= rowBox.left && box.right <= rowBox.right) return
    const rtl = getComputedStyle(row).direction === 'rtl'
    row.scrollBy({
      left: rtl ? box.right - rowBox.right : box.left - rowBox.left,
    })
  }, [weekKey])

  return (
    <Box
      ref={rowRef}
      sx={{
        display: 'flex',
        gap: 2,
        overflowX: 'auto',
        pb: 2,
        scrollPaddingInline: 8,
        scrollSnapType: 'x proximity',
        '& > section': { scrollSnapAlign: 'start' },
      }}
    >
      {overdue.length > 0 && (
        <Column
          count={overdue.length}
          label={t('common:agenda.overdue')}
          tone='danger.plainColor'
        >
          {renderTasks(overdue)}
        </Column>
      )}

      {days.map(day => {
        const key = day.format('YYYY-MM-DD')
        const tasks = choresByDay.get(key) || []
        const isToday = day.isSame(today, 'day')
        const isPast = day.isBefore(today, 'day')
        const relative = isToday
          ? t('common:calendar.today')
          : day.isSame(moment(today).add(1, 'day'), 'day')
            ? t('common:calendar.tomorrow')
            : null
        return (
          <Column
            key={key}
            count={tasks.length}
            isToday={isToday}
            label={relative || day.format('dddd')}
            sublabel={shortDate(day)}
            tone={
              isPast && tasks.length > 0
                ? 'danger.plainColor'
                : isToday
                  ? 'primary.plainColor'
                  : isPast
                    ? 'text.tertiary'
                    : 'text.primary'
            }
          >
            {tasks.length > 0 && renderTasks(tasks)}
            {/* A task can't be planned for a day that's already over. */}
            {onAddTask && !isPast && (
              <Button
                size='sm'
                variant='plain'
                color='neutral'
                startDecorator={<Add />}
                aria-label={t('calendarView.addTaskOn', {
                  day: day.format('dddd, LL'),
                })}
                onClick={() => onAddTask(day.toDate())}
                sx={{
                  color: 'text.tertiary',
                  fontWeight: 'md',
                  justifyContent: 'flex-start',
                  mt: 0.5,
                  '&:hover': { color: 'primary.plainColor' },
                }}
              >
                {t('calendarView.addTaskShort')}
              </Button>
            )}
          </Column>
        )
      })}
    </Box>
  )
}

WeekColumns.propTypes = {
  choresByDay: PropTypes.instanceOf(Map).isRequired,
  days: PropTypes.array.isRequired,
  onAddTask: PropTypes.func,
  overdue: PropTypes.array.isRequired,
  renderTasks: PropTypes.func.isRequired,
  today: PropTypes.object.isRequired,
}

export default WeekColumns
