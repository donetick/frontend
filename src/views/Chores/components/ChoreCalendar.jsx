import { Add, ChevronLeft, ChevronRight } from '@mui/icons-material'
import {
  Box,
  Button,
  IconButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/joy'
import { keyframes } from '@mui/system'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { viewportMedia } from '../../../constants/responsive'
import { useLocalization } from '../../../contexts/LocalizationContext'
import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'
import WeekColumns from './WeekColumns'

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

const startOfWeek = (date, weekStart) =>
  moment(date)
    .startOf('day')
    .subtract((moment(date).day() - weekStart + 7) % 7, 'days')

const gridStart = (month, weekStart) =>
  startOfWeek(moment(month).startOf('month'), weekStart)

// "December 2026", or "Dec – Jan 2027" when the week straddles two months.
const weekTitle = (start, end) => {
  if (start.isSame(end, 'month')) return start.format('MMMM YYYY')
  if (start.isSame(end, 'year'))
    return `${start.format('MMM')} – ${end.format('MMM YYYY')}`
  return `${start.format('MMM YYYY')} – ${end.format('MMM YYYY')}`
}

const shortDate = day =>
  day.toDate().toLocaleDateString(moment.locale(), {
    day: 'numeric',
    month: 'short',
  })

const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** One day in the month grid or week strip: its number, and dots for tasks. */
const DayCell = ({ count, day, inMonth, isSelected, onPick, today }) => {
  const { t } = useTranslation(['chores', 'common'])
  const key = dayKey(day)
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
      data-day={key}
      aria-label={label}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      tabIndex={isSelected ? 0 : -1}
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

DayCell.propTypes = {
  count: PropTypes.number.isRequired,
  day: PropTypes.object.isRequired,
  inMonth: PropTypes.bool.isRequired,
  isSelected: PropTypes.bool.isRequired,
  onPick: PropTypes.func.isRequired,
  today: PropTypes.object.isRequired,
}

/**
 * The week read top to bottom: every day gets a heading, so the shape of the
 * week shows at a glance; days with nothing due stay a single quiet line.
 */
const WeekAgenda = ({
  choresByDay,
  days,
  onAddTask,
  overdue,
  renderTasks,
  today,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  return (
    <>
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
        const isLate = tasks.length > 0 && day.isBefore(today, 'day')
        const relative = isToday
          ? t('common:calendar.today')
          : day.isSame(moment(today).add(1, 'day'), 'day')
            ? t('common:calendar.tomorrow')
            : day.isSame(moment(today).subtract(1, 'day'), 'day')
              ? t('common:calendar.yesterday')
              : null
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
              // Clears the sticky app bar when scrolled to.
              scrollMarginTop: 72,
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
                {relative || day.format('dddd')}
              </Typography>
              <Typography level='body-sm' textColor='text.tertiary'>
                {shortDate(day)}
                {tasks.length > 0 &&
                  ` · ${
                    isLate
                      ? t('calendarView.overdueCount', {
                          count: tasks.length,
                        })
                      : t('calendarView.taskCount', { count: tasks.length })
                  }`}
              </Typography>
              {onAddTask && (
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
    </>
  )
}

WeekAgenda.propTypes = {
  choresByDay: PropTypes.instanceOf(Map).isRequired,
  days: PropTypes.array.isRequired,
  onAddTask: PropTypes.func,
  overdue: PropTypes.array.isRequired,
  renderTasks: PropTypes.func.isRequired,
  today: PropTypes.object.isRequired,
}

/** Month | Week: how far the calendar zooms out. */
const RangeToggle = ({ isWide, onChange, value }) => {
  const { t } = useTranslation('chores')
  return (
    <ToggleButtonGroup
      size='sm'
      value={value}
      onChange={(_event, next) => next && onChange(next)}
      aria-label={t('calendarView.rangeLabel')}
      sx={{
        me: isWide ? 1 : 0,
        mb: isWide ? 0 : 1.5,
        '& > button': {
          minWidth: 64,
          [viewportMedia.mobile]: { minHeight: 44 },
        },
      }}
    >
      <Button value='month'>{t('calendarView.month')}</Button>
      <Button value='week'>{t('calendarView.week')}</Button>
    </ToggleButtonGroup>
  )
}

RangeToggle.propTypes = {
  isWide: PropTypes.bool.isRequired,
  onChange: PropTypes.func.isRequired,
  value: PropTypes.string.isRequired,
}

/**
 * The task list laid out by due date, at two zoom levels:
 * - Month: two months side by side on wider screens, one on phones, and the
 *   chosen day's tasks below.
 * - Week: on wide screens, a column per day side by side; on phones, a row
 *   of days and then the whole week top to bottom.
 * Colour only reports overdue days; how many tasks a day has is told by
 * quiet dots.
 */
const ChoreCalendar = ({
  chores,
  onAddTask,
  onRangeChange,
  onSelectDate,
  range,
  renderTasks,
  selectedDate,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const { firstDayOfWeek } = useLocalization()
  const weekStart = [0, 1, 6].includes(firstDayOfWeek) ? firstDayOfWeek : 0
  const isWide = useResponsiveQuery('mediumUp')

  const isWeek = range === 'week'
  // Wide screens lay the week out as columns; phones read it top to bottom.
  const isWeekColumns = isWeek && isWide

  const monthCount = isWide && !isWeek ? 2 : 1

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
  const listRef = useRef(null)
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

  // The week shown is always the selected day's week: paging moves the
  // selection with it, so there is one thing to keep track of.
  const weekStartDay = startOfWeek(selected, weekStart)
  const weekKey = dayKey(weekStartDay)
  const weekDays = Array.from({ length: 7 }, (_, d) =>
    moment(weekStartDay).add(d, 'days'),
  )
  const weekEndDay = weekDays[6]
  const weekHasToday = today.isBetween(weekStartDay, weekEndDay, 'day', '[]')

  const page = offset =>
    isWeek
      ? select(moment(selected).add(offset * 7, 'days'))
      : showMonth(offset)

  const isOnToday = isWeekColumns
    ? weekHasToday
    : isWeek
      ? selected.isSame(today, 'day')
      : selected.isSame(today, 'day') && month.isSame(today, 'month')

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

  const rangeToggle = (
    <RangeToggle isWide={isWide} onChange={onRangeChange} value={range} />
  )

  const controls = (
    <>
      {isWide && rangeToggle}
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
        aria-label={t(
          isWeek ? 'calendarView.previousWeek' : 'calendarView.previousMonth',
        )}
        onClick={() => page(-1)}
      >
        <ChevronLeft className='rtl-flip' />
      </IconButton>
      <IconButton
        variant='plain'
        color='neutral'
        aria-label={t(
          isWeek ? 'calendarView.nextWeek' : 'calendarView.nextMonth',
        )}
        onClick={() => page(1)}
      >
        <ChevronRight className='rtl-flip' />
      </IconButton>
    </>
  )

  // `shownMonth` is null in the week strip, where every day belongs.
  const renderDay = (day, shownMonth) => {
    const key = dayKey(day)
    const inMonth = !shownMonth || day.isSame(shownMonth, 'month')
    // Side by side, a neighbour's days would show twice; leave them blank.
    if (!inMonth && monthCount > 1) {
      return <Box key={key} aria-hidden sx={{ minHeight: 48 }} />
    }
    return (
      <DayCell
        key={key}
        count={choresByDay.get(key)?.length || 0}
        day={day}
        inMonth={inMonth}
        isSelected={key === selectedKey}
        onPick={() => (shownMonth ? select(day) : pickWeekDay(day))}
        today={today}
      />
    )
  }

  const weekdayHeader = (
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
  )

  // Picking a day in the strip brings its part of the list into view; arrow
  // keys only move the choice, so the strip never scrolls away under focus.
  const pickWeekDay = day => {
    select(day)
    listRef.current
      ?.querySelector(`[data-week-day="${dayKey(day)}"]`)
      ?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      })
  }

  // Overdue from before this week has no day below to sit under, so it
  // gathers at the top — only while looking at the current week.
  const overdueBeforeWeek = weekHasToday
    ? chores.filter(
        chore =>
          chore.nextDueDate &&
          moment(chore.nextDueDate).isBefore(weekStartDay, 'day'),
      )
    : []

  const weekHeader = (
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
        {weekTitle(weekStartDay, weekEndDay)}
      </Typography>
      {controls}
    </Box>
  )

  const weekColumnsView = (
    <>
      {weekHeader}
      <Box
        key={weekKey}
        sx={{
          animation: `${fadeIn} 160ms cubic-bezier(0.25, 1, 0.5, 1)`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }}
      >
        <WeekColumns
          choresByDay={choresByDay}
          days={weekDays}
          onAddTask={onAddTask}
          overdue={overdueBeforeWeek}
          renderTasks={renderTasks}
          today={today}
        />
      </Box>
    </>
  )

  const weekView = (
    <>
      <Box ref={gridRef} onKeyDown={handleKeyDown}>
        {weekHeader}
        {weekdayHeader}
        <Box
          key={weekKey}
          sx={{
            animation: `${fadeIn} 160ms cubic-bezier(0.25, 1, 0.5, 1)`,
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            '@media (prefers-reduced-motion: reduce)': {
              animation: 'none',
            },
          }}
        >
          {weekDays.map(day => renderDay(day, null))}
        </Box>
      </Box>

      <Box
        ref={listRef}
        key={weekKey}
        sx={{
          animation: `${fadeIn} 160ms cubic-bezier(0.25, 1, 0.5, 1)`,
          mt: 3,
          '@media (prefers-reduced-motion: reduce)': {
            animation: 'none',
          },
        }}
      >
        <WeekAgenda
          days={weekDays}
          choresByDay={choresByDay}
          onAddTask={onAddTask}
          overdue={overdueBeforeWeek}
          renderTasks={renderTasks}
          today={today}
        />
      </Box>
    </>
  )

  const monthView = (
    <>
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

            {weekdayHeader}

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
    </>
  )

  return (
    <Box sx={{ mb: 4, mt: 1 }}>
      {!isWide && rangeToggle}

      {isWeekColumns ? weekColumnsView : isWeek ? weekView : monthView}
    </Box>
  )
}

ChoreCalendar.propTypes = {
  chores: PropTypes.array.isRequired,
  onAddTask: PropTypes.func,
  onRangeChange: PropTypes.func.isRequired,
  onSelectDate: PropTypes.func.isRequired,
  range: PropTypes.oneOf(['month', 'week']).isRequired,
  renderTasks: PropTypes.func.isRequired,
  selectedDate: PropTypes.instanceOf(Date),
}

export default ChoreCalendar
