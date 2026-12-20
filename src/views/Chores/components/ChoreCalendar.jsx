import { Add, ChevronLeft, ChevronRight } from '@mui/icons-material'
import { Box, Button, IconButton, Typography } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../contexts/LocalizationContext'
import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'
import CalendarDayCell, { WeekdayHeader } from './CalendarDayCell'
import {
  dayKey,
  fadeInSx,
  normalizeWeekStart,
  relativeDayName,
  startOfWeek,
  useBusyMonths,
  useChoresByDay,
  useToday,
  weekdayNames,
} from './calendarUtils'
import MonthYearPicker from './MonthYearPicker'

// Six rows always: the grid keeps its height from month to month, so the
// day's tasks below it don't jump when paging.
const GRID_DAYS = 42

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
  const weekStart = normalizeWeekStart(firstDayOfWeek)
  const monthCount = useResponsiveQuery('mediumUp') ? 2 : 1
  const today = useToday()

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

  const choresByDay = useChoresByDay(chores)
  const busyMonths = useBusyMonths(chores)

  // Jumping to a month shows it and picks a day in it, so the list below
  // follows: today when it's the current month, otherwise the 1st.
  const jumpTo = target => {
    setMonth(moment(target).startOf('month'))
    select(target.isSame(today, 'month') ? today : target)
  }

  const months = useMemo(
    () =>
      Array.from({ length: monthCount }, (_, i) => {
        const shown = moment(month).add(i, 'months')
        const start = startOfWeek(moment(shown).startOf('month'), weekStart)
        return {
          days: Array.from({ length: GRID_DAYS }, (_, d) =>
            moment(start).add(d, 'days'),
          ),
          month: shown,
        }
      }),
    [month, monthCount, weekStart],
  )

  // moment's locale is switched globally; the month re-renders with it.
  const weekdays = weekdayNames(weekStart)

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

  const relativeName = relativeDayName(selected, today, t)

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
    return (
      <CalendarDayCell
        key={key}
        count={choresByDay.get(key)?.length || 0}
        day={day}
        inMonth={inMonth}
        isSelected={key === selectedKey}
        onPick={() => select(day)}
        today={today}
      />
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
              <Box
                component='h2'
                aria-live='polite'
                sx={{ display: 'flex', flex: 1, m: 0, minWidth: 0 }}
              >
                {index === 0 ? (
                  <MonthYearPicker
                    busyMonths={busyMonths}
                    label={shownMonth.format('MMMM YYYY')}
                    onPick={jumpTo}
                    shown={shownMonth}
                    today={today}
                  />
                ) : (
                  <Typography
                    level='title-lg'
                    sx={{ textTransform: 'capitalize' }}
                  >
                    {shownMonth.format('MMMM YYYY')}
                  </Typography>
                )}
              </Box>
              {/* One set of controls, at the end of the row. */}
              {index === monthCount - 1 && controls}
            </Box>

            <WeekdayHeader weekdays={weekdays} />

            <Box
              key={shownMonth.format('YYYY-MM')}
              sx={{
                ...fadeInSx,
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                rowGap: 0.25,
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
