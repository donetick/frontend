import { ChevronLeft, ChevronRight } from '@mui/icons-material'
import { Box, Button, IconButton, Typography } from '@mui/joy'
import { keyframes } from '@mui/system'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../../contexts/LocalizationContext'
import { useResponsiveQuery } from '../../../hooks/useResponsiveQuery'
import CalendarDayCell, { WeekdayHeader } from './CalendarDayCell'
import {
  DAY_KEY,
  dayKey,
  fadeInSx,
  normalizeWeekStart,
  prefersReducedMotion,
  startOfWeek,
  useBusyMonths,
  useChoresByDay,
  useToday,
  weekdayNames,
} from './calendarUtils'
import MonthYearPicker from './MonthYearPicker'
import WeekAgenda from './WeekAgenda'
import WeekBoard from './WeekBoard'

// A horizontal swipe on the strip pages the week; it must be clearly
// sideways so a vertical scroll that starts on the strip isn't mistaken.
const SWIPE_MIN = 40

// The incoming week slides in from the side it was paged towards.
const slideIn = keyframes`
  from { opacity: 0; transform: translateX(var(--week-slide-from)); }
  to { opacity: 1; transform: none; }
`

// "December 2026", or "Dec – Jan 2027" when the week straddles two months.
const weekTitle = (start, end) => {
  if (start.isSame(end, 'month')) return start.format('MMMM YYYY')
  if (start.isSame(end, 'year'))
    return `${start.format('MMM')} – ${end.format('MMM YYYY')}`
  return `${start.format('MMM YYYY')} – ${end.format('MMM YYYY')}`
}

const isRtl = () => document.documentElement.dir === 'rtl'

/**
 * One week of tasks by due date.
 * - Wide screens: a column per day with board cards; drag a card to another
 *   day to move its due date.
 * - Phones: a strip of the seven days that stays pinned while scrolling and
 *   pages with a swipe, then the week read top to bottom.
 */
const ChoreWeek = ({
  chores,
  handleChoreAction,
  handleLabelFiltering,
  isMultiSelectMode = false,
  membersData,
  onAddTask,
  onSelectDate,
  renderTasks,
  selectedChores,
  selectedDate,
  toggleChoreSelection,
}) => {
  const { t } = useTranslation(['chores', 'common'])
  const { firstDayOfWeek } = useLocalization()
  const weekStart = normalizeWeekStart(firstDayOfWeek)
  const isWide = useResponsiveQuery('mediumUp')
  const today = useToday()

  // A dropped card shows on its new day straight away, not after the server
  // answers; the override goes once the task list itself has caught up.
  const [pendingMoves, setPendingMoves] = useState({})
  const shownChores = useMemo(
    () =>
      Object.keys(pendingMoves).length === 0
        ? chores
        : chores.map(chore =>
            pendingMoves[chore.id]
              ? { ...chore, nextDueDate: pendingMoves[chore.id] }
              : chore,
          ),
    [chores, pendingMoves],
  )
  const choresByDay = useChoresByDay(shownChores)
  const busyMonths = useBusyMonths(chores)

  const selected = moment(selectedDate || today).startOf('day')
  const selectedKey = dayKey(selected)
  const weekStartDay = startOfWeek(selected, weekStart)
  const weekKey = dayKey(weekStartDay)
  const days = Array.from({ length: 7 }, (_, d) =>
    moment(weekStartDay).add(d, 'days'),
  )
  const weekEnd = days[6]
  const weekHasToday = today.isBetween(weekStartDay, weekEnd, 'day', '[]')

  // Overdue from before this week has no day here to sit under, so it
  // gathers first — only while looking at the current week.
  const overdue = weekHasToday
    ? shownChores.filter(
        chore =>
          chore.nextDueDate &&
          moment(chore.nextDueDate).isBefore(weekStartDay, 'day'),
      )
    : []

  const select = date => onSelectDate(moment(date).toDate())

  // Which way the last page went, for the slide. 0 = no slide (first paint,
  // "Today", tapping a day).
  const [slide, setSlide] = useState(0)
  const page = offset => {
    setSlide(offset)
    select(moment(selected).add(offset * 7, 'days'))
  }
  // Jumping to a month opens the week it starts in, or this week for the
  // current month.
  const jumpTo = target => {
    setSlide(0)
    select(target.isSame(today, 'month') ? today : target)
  }
  const goToToday = () => {
    setSlide(0)
    select(today)
  }

  const moveTask = (chore, targetKey) => {
    const from = moment(chore.nextDueDate)
    const next = moment(targetKey, DAY_KEY)
      .set({
        hour: from.hour(),
        minute: from.minute(),
        second: from.second(),
        millisecond: from.millisecond(),
      })
      .toISOString()
    setPendingMoves(prev => ({ ...prev, [chore.id]: next }))
    Promise.resolve(
      // A copy: the action handler writes the new date onto what it's given.
      handleChoreAction('changeDueDate', { ...chore }, { date: next }),
    ).finally(() =>
      setPendingMoves(prev => {
        const rest = { ...prev }
        delete rest[chore.id]
        return rest
      }),
    )
  }

  // Phones: tapping a day in the strip scrolls the list to it.
  const agendaRef = useRef(null)
  const pickDay = day => {
    setSlide(0)
    select(day)
    agendaRef.current
      ?.querySelector(`[data-week-day="${dayKey(day)}"]`)
      ?.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'start',
      })
  }

  // Arrow keys move the choice along the strip; focus follows it.
  const stripRef = useRef(null)
  const focusAfterMove = useRef(false)
  useEffect(() => {
    if (!focusAfterMove.current) return
    focusAfterMove.current = false
    stripRef.current
      ?.querySelector(`[data-day="${selectedKey}"]`)
      ?.focus({ preventScroll: true })
  }, [selectedKey])

  const handleKeyDown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const forward = (event.key === 'ArrowRight') !== isRtl()
    const next = moment(selected).add(forward ? 1 : -1, 'days')
    if (!next.isSame(weekStartDay, 'week')) setSlide(forward ? 1 : -1)
    focusAfterMove.current = true
    select(next)
  }

  const touchStart = useRef(null)
  const handleTouchStart = event => {
    const touch = event.touches[0]
    touchStart.current = { x: touch.clientX, y: touch.clientY }
  }
  const handleTouchEnd = event => {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return
    // Swiping towards the start edge brings the next week in from the end.
    const forward = dx < 0 !== isRtl()
    page(forward ? 1 : -1)
  }

  const slideFrom = slide === 0 ? 0 : slide > 0 !== isRtl() ? 32 : -32
  const pageSx =
    slide === 0
      ? fadeInSx
      : {
          '--week-slide-from': `${slideFrom}px`,
          animation: `${slideIn} 220ms cubic-bezier(0.25, 1, 0.5, 1)`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }

  const header = (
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
        <MonthYearPicker
          busyMonths={busyMonths}
          label={weekTitle(weekStartDay, weekEnd)}
          onPick={jumpTo}
          shown={selected}
          today={today}
        />
      </Box>
      {!(isWide ? weekHasToday : selected.isSame(today, 'day')) && (
        <Button size='sm' variant='plain' color='neutral' onClick={goToToday}>
          {t('common:calendar.today')}
        </Button>
      )}
      <IconButton
        variant='plain'
        color='neutral'
        aria-label={t('calendarView.previousWeek')}
        onClick={() => page(-1)}
      >
        <ChevronLeft className='rtl-flip' />
      </IconButton>
      <IconButton
        variant='plain'
        color='neutral'
        aria-label={t('calendarView.nextWeek')}
        onClick={() => page(1)}
      >
        <ChevronRight className='rtl-flip' />
      </IconButton>
    </Box>
  )

  if (isWide) {
    return (
      <Box sx={{ mb: 4, mt: 1 }}>
        {header}
        <Box key={weekKey} sx={pageSx}>
          <WeekBoard
            choresByDay={choresByDay}
            days={days}
            handleChoreAction={handleChoreAction}
            handleLabelFiltering={handleLabelFiltering}
            isMultiSelectMode={isMultiSelectMode}
            membersData={membersData}
            onAddTask={onAddTask}
            onMoveTask={moveTask}
            overdue={overdue}
            selectedChores={selectedChores}
            today={today}
            toggleChoreSelection={toggleChoreSelection}
          />
        </Box>
      </Box>
    )
  }

  return (
    <Box sx={{ mb: 4, mt: 1 }}>
      {header}

      {/* Pinned under the app bar, which itself slides away on scroll-down;
          `--app-header-offset` follows it so the strip never hides under it
          or the status bar, or leaves a gap above. */}
      <Box
        ref={stripRef}
        onKeyDown={handleKeyDown}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        sx={{
          bgcolor: 'background.body',
          borderBottom: '1px solid',
          borderColor: 'divider',
          mx: -1,
          overflow: 'hidden',
          pb: 0.5,
          position: 'sticky',
          px: 1,
          top: 'var(--app-header-offset, 0px)',
          touchAction: 'pan-y',
          transition: 'top 220ms ease',
          // Above the task rows scrolling beneath it, below menus and sheets.
          zIndex: 10,
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}
      >
        <WeekdayHeader weekdays={weekdayNames(weekStart)} />
        <Box
          key={weekKey}
          sx={{
            ...pageSx,
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
          }}
        >
          {days.map(day => {
            const key = dayKey(day)
            return (
              <CalendarDayCell
                key={key}
                count={choresByDay.get(key)?.length || 0}
                day={day}
                isSelected={key === selectedKey}
                onPick={() => pickDay(day)}
                today={today}
              />
            )
          })}
        </Box>
      </Box>

      <Box key={weekKey} sx={{ ...fadeInSx, mt: 2 }}>
        <WeekAgenda
          ref={agendaRef}
          choresByDay={choresByDay}
          days={days}
          onAddTask={onAddTask}
          overdue={overdue}
          renderTasks={renderTasks}
          today={today}
        />
      </Box>
    </Box>
  )
}

ChoreWeek.propTypes = {
  chores: PropTypes.array.isRequired,
  handleChoreAction: PropTypes.func.isRequired,
  handleLabelFiltering: PropTypes.func,
  isMultiSelectMode: PropTypes.bool,
  membersData: PropTypes.object,
  onAddTask: PropTypes.func,
  onSelectDate: PropTypes.func.isRequired,
  renderTasks: PropTypes.func.isRequired,
  selectedChores: PropTypes.instanceOf(Set).isRequired,
  selectedDate: PropTypes.instanceOf(Date),
  toggleChoreSelection: PropTypes.func.isRequired,
}

export default ChoreWeek
