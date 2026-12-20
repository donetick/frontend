import { Add, ChevronLeft, ChevronRight } from '@mui/icons-material'
import { Box, Button, IconButton, Typography } from '@mui/joy'
import { keyframes } from '@mui/system'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../contexts/LocalizationContext'
import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'

const DAY_KEY = 'YYYY-MM-DD'
// Six rows always: the grid keeps its height from month to month, so the
// day's tasks below it don't jump when paging.
const GRID_DAYS = 42
const MAX_DOTS = 3

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

const dayKey = date => moment(date).format(DAY_KEY)

const gridStart = (month, weekStart) => {
  const first = moment(month).startOf('month')
  return first.subtract((first.day() - weekStart + 7) % 7, 'days')
}

/**
 * The task list laid out by due date: two months side by side on wider
 * screens, one on phones, and the chosen day's tasks below. Colour only
 * reports overdue days; how many tasks a day has is told by quiet dots.
 */
const ChoreCalendar = ({
  chores,
  onAddTask,
  onSelectDate,
  renderTasks,
  selectedDate,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const { firstDayOfWeek } = useLocalization()
  const weekStart = [0, 1, 6].includes(firstDayOfWeek) ? firstDayOfWeek : 0
  const monthCount = useResponsiveQuery('mediumUp') ? 2 : 1

  // The day rolls over while the page stays open.
  const [today, setToday] = useState(() => moment().startOf('day'))
  useEffect(() => {
    const refresh = () => {
      const now = moment().startOf('day')
      setToday(prev => (prev.isSame(now) ? prev : now))
    }
    const interval = setInterval(refresh, 60 * 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  const selected = moment(selectedDate || today).startOf('day')
  const [month, setMonth] = useState(() => moment(selected).startOf('month'))

  // A date chosen elsewhere (or "today" rolling over) brings its month into
  // view. Adjusted while rendering, so the old months never paint first.
  const selectedKey = dayKey(selected)
  const [shownKey, setShownKey] = useState(selectedKey)
  if (shownKey !== selectedKey) {
    setShownKey(selectedKey)
    const lastMonth = moment(month).add(monthCount - 1, 'months')
    if (selected.isBefore(month, 'month')) {
      setMonth(moment(selected).startOf('month'))
    } else if (selected.isAfter(lastMonth, 'month')) {
      setMonth(
        moment(selected)
          .startOf('month')
          .subtract(monthCount - 1, 'months'),
      )
    }
  }

  const choresByDay = useMemo(() => {
    const map = new Map()
    for (const chore of chores) {
      if (!chore.nextDueDate) continue
      const key = dayKey(chore.nextDueDate)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(chore)
    }
    return map
  }, [chores])

  const months = useMemo(
    () =>
      Array.from({ length: monthCount }, (_, i) => {
        const shown = moment(month).add(i, 'months')
        const start = gridStart(shown, weekStart)
        return {
          days: Array.from({ length: GRID_DAYS }, (_, d) =>
            moment(start).add(d, 'days'),
          ),
          month: shown,
        }
      }),
    [month, monthCount, weekStart],
  )

  const weekdays = useMemo(() => {
    const names = moment.weekdaysMin()
    const long = moment.weekdays()
    return Array.from({ length: 7 }, (_, i) => {
      const index = (weekStart + i) % 7
      return { long: long[index], short: names[index] }
    })
    // moment's locale is switched globally; the month re-renders with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart, month])

  // Arrow keys move the choice; focus follows it onto the new day.
  const gridRef = useRef(null)
  const focusAfterMove = useRef(false)
  useEffect(() => {
    if (!focusAfterMove.current) return
    focusAfterMove.current = false
    gridRef.current
      ?.querySelector(`[data-day="${selectedKey}"]`)
      ?.focus({ preventScroll: true })
  }, [selectedKey, month])

  const select = date => onSelectDate(moment(date).toDate())

  const handleKeyDown = event => {
    const steps = {
      ArrowDown: 7,
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
    }
    let step = steps[event.key]
    if (step === undefined) return
    if (
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
      document.documentElement.dir === 'rtl'
    ) {
      step = -step
    }
    event.preventDefault()
    focusAfterMove.current = true
    select(moment(selected).add(step, 'days'))
  }

  const showMonth = offset =>
    setMonth(prev => moment(prev).add(offset, 'months'))

  const isOnToday =
    selected.isSame(today, 'day') && month.isSame(today, 'month')

  const dayChores = choresByDay.get(selectedKey) || []
  const isTodaySelected = selected.isSame(today, 'day')
  const overdue = isTodaySelected
    ? chores.filter(
        chore => chore.nextDueDate && moment(chore.nextDueDate).isBefore(today),
      )
    : []

  const relativeName = selected.isSame(today, 'day')
    ? t('common:calendar.today')
    : selected.isSame(moment(today).add(1, 'day'), 'day')
      ? t('common:calendar.tomorrow')
      : selected.isSame(moment(today).subtract(1, 'day'), 'day')
        ? t('common:calendar.yesterday')
        : null

  const controls = (
    <>
      {!isOnToday && (
        <Button
          size='sm'
          variant='plain'
          color='neutral'
          onClick={() => {
            setMonth(moment(today).startOf('month'))
            select(today)
          }}
        >
          {t('common:calendar.today')}
        </Button>
      )}
      <IconButton
        variant='plain'
        color='neutral'
        aria-label={t('calendarView.previousMonth')}
        onClick={() => showMonth(-1)}
      >
        <ChevronLeft className='rtl-flip' />
      </IconButton>
      <IconButton
        variant='plain'
        color='neutral'
        aria-label={t('calendarView.nextMonth')}
        onClick={() => showMonth(1)}
      >
        <ChevronRight className='rtl-flip' />
      </IconButton>
    </>
  )

  const renderDay = (day, shownMonth) => {
    const key = dayKey(day)
    const inMonth = day.isSame(shownMonth, 'month')
    // Side by side, a neighbour's days would show twice; leave them blank.
    if (!inMonth && monthCount > 1) {
      return <Box key={key} aria-hidden sx={{ minHeight: 48 }} />
    }
    const count = choresByDay.get(key)?.length || 0
    const isSelected = key === selectedKey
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
        key={key}
        component='button'
        type='button'
        data-day={key}
        aria-label={label}
        aria-pressed={isSelected}
        aria-current={isToday ? 'date' : undefined}
        tabIndex={isSelected ? 0 : -1}
        onClick={() => select(day)}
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

  return (
    <Box sx={{ mb: 4, mt: 1 }}>
      <Box
        ref={gridRef}
        onKeyDown={handleKeyDown}
        sx={{
          display: 'grid',
          gap: 5,
          gridTemplateColumns: `repeat(${monthCount}, minmax(0, 1fr))`,
        }}
      >
        {months.map(({ days, month: shownMonth }, index) => (
          <Box key={index}>
            <Box
              sx={{
                alignItems: 'center',
                display: 'flex',
                gap: 0.5,
                mb: 1,
                minHeight: 44,
              }}
            >
              <Typography
                component='h2'
                level='title-lg'
                aria-live='polite'
                sx={{ flex: 1, minWidth: 0, textTransform: 'capitalize' }}
              >
                {shownMonth.format('MMMM YYYY')}
              </Typography>
              {/* One set of controls, at the end of the row. */}
              {index === monthCount - 1 && controls}
            </Box>

            <Box
              aria-hidden
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                mb: 0.5,
              }}
            >
              {weekdays.map(day => (
                <Typography
                  key={day.long}
                  level='body-xs'
                  sx={{
                    color: 'text.tertiary',
                    fontWeight: 'md',
                    textAlign: 'center',
                  }}
                >
                  {day.short}
                </Typography>
              ))}
            </Box>

            <Box
              key={shownMonth.format('YYYY-MM')}
              sx={{
                animation: `${fadeIn} 160ms cubic-bezier(0.25, 1, 0.5, 1)`,
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                rowGap: 0.25,
                '@media (prefers-reduced-motion: reduce)': {
                  animation: 'none',
                },
              }}
            >
              {days.map(day => renderDay(day, shownMonth))}
            </Box>
          </Box>
        ))}
      </Box>

      <Box component='section' sx={{ mt: 4 }}>
        <Box sx={{ mb: 1.5, minHeight: 44 }}>
          <Typography component='h2' level='title-lg'>
            {relativeName || selected.format('dddd')}
          </Typography>
          <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
            {relativeName ? selected.format('dddd, LL') : selected.format('LL')}
          </Typography>
        </Box>

        {overdue.length > 0 && (
          <Box sx={{ mb: 3 }}>
            <Typography
              component='h3'
              level='title-sm'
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

        {overdue.length > 0 && dayChores.length > 0 && (
          <Typography
            component='h3'
            level='title-sm'
            endDecorator={
              <Typography level='body-xs' textColor='text.tertiary'>
                {dayChores.length}
              </Typography>
            }
            sx={{ mb: 1 }}
          >
            {t('calendarView.dueToday')}
          </Typography>
        )}

        {dayChores.length > 0
          ? renderTasks(dayChores)
          : overdue.length === 0 && (
              <Typography
                level='body-md'
                sx={{ color: 'text.secondary', py: 1 }}
              >
                {t('list.nothingScheduled')}
              </Typography>
            )}

        {onAddTask && (
          <Button
            size='sm'
            variant='plain'
            startDecorator={<Add />}
            onClick={() => onAddTask(selected.toDate())}
            sx={{ minHeight: 44, mt: 1, mx: -1 }}
          >
            {t('calendarView.addTask')}
          </Button>
        )}
      </Box>
    </Box>
  )
}

ChoreCalendar.propTypes = {
  chores: PropTypes.array.isRequired,
  onAddTask: PropTypes.func,
  onSelectDate: PropTypes.func.isRequired,
  renderTasks: PropTypes.func.isRequired,
  selectedDate: PropTypes.instanceOf(Date),
}

export default ChoreCalendar
