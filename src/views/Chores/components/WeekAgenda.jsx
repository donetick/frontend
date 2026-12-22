import { Add } from '@mui/icons-material'
import { Box, IconButton, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

import { dayKey, relativeDayName, shortDate } from './calendarUtils'

/**
 * The week read top to bottom (phones): every day gets a heading, so the
 * shape of the week shows at a glance; days with nothing due stay a single
 * quiet line.
 */
const WeekAgenda = forwardRef(function WeekAgenda(
  { choresByDay, days, onAddTask, overdue, renderTasks, today },
  ref,
) {
  const { t } = useTranslation(['chores', 'common'])
  return (
    <Box ref={ref}>
      {overdue.length > 0 && (
        <Box component='section' sx={{ mb: 3 }}>
          <Typography
            component='h3'
            level='title-md'
            textColor='danger.plainColor'
            endDecorator={
              <Typography level='body-xs' textColor='text.tertiary'>
                {overdue.length}
              </Typography>
            }
            sx={{ mb: 1 }}
          >
            {t('common:agenda.overdue')}
          </Typography>
          {renderTasks(overdue)}
        </Box>
      )}

      {days.map((day, index) => {
        const key = dayKey(day)
        const tasks = choresByDay.get(key) || []
        const isToday = day.isSame(today, 'day')
        const isPast = day.isBefore(today, 'day')
        const isLate = tasks.length > 0 && isPast
        return (
          <Box
            key={key}
            component='section'
            data-week-day={key}
            aria-label={day.format('dddd, LL')}
            sx={{
              borderTop: index === 0 ? 0 : '1px solid',
              borderColor: 'divider',
              pb: tasks.length > 0 ? 2 : 0,
              // Lands below the app bar and the sticky week strip.
              scrollMarginTop: 'calc(var(--app-header-offset, 0px) + 96px)',
            }}
          >
            <Box
              sx={{
                alignItems: 'baseline',
                display: 'flex',
                gap: 1,
                minHeight: 44,
                pt: 1,
              }}
            >
              <Typography
                component='h3'
                level='title-md'
                textColor={
                  isLate
                    ? 'danger.plainColor'
                    : isToday
                      ? 'primary.plainColor'
                      : tasks.length === 0
                        ? 'text.tertiary'
                        : 'text.primary'
                }
                sx={{ textTransform: 'capitalize' }}
              >
                {relativeDayName(day, today, t) || day.format('dddd')}
              </Typography>
              <Typography level='body-sm' textColor='text.tertiary'>
                {shortDate(day)}
                {tasks.length > 0 &&
                  ` · ${
                    isLate
                      ? t('calendarView.overdueCount', { count: tasks.length })
                      : t('calendarView.taskCount', { count: tasks.length })
                  }`}
              </Typography>
              {/* A task can't be planned for a day that's already over. */}
              {onAddTask && !isPast && (
                <IconButton
                  size='sm'
                  variant='plain'
                  color='neutral'
                  aria-label={t('calendarView.addTaskOn', {
                    day: day.format('dddd, LL'),
                  })}
                  onClick={() => onAddTask(day.toDate())}
                  sx={{
                    alignSelf: 'center',
                    color: 'text.tertiary',
                    ms: 'auto',
                  }}
                >
                  <Add />
                </IconButton>
              )}
            </Box>
            {tasks.length > 0 && renderTasks(tasks)}
          </Box>
        )
      })}
    </Box>
  )
})

WeekAgenda.propTypes = {
  choresByDay: PropTypes.instanceOf(Map).isRequired,
  days: PropTypes.array.isRequired,
  onAddTask: PropTypes.func,
  overdue: PropTypes.array.isRequired,
  renderTasks: PropTypes.func.isRequired,
  today: PropTypes.object.isRequired,
}

export default WeekAgenda
