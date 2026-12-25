import { ChevronLeft, ChevronRight } from '@mui/icons-material'
import { Box, IconButton } from '@mui/joy'
import moment from 'moment'
import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MOTION } from '../../constants/motion'
import { useLocalization } from '../../contexts/LocalizationContext'
import { formatIntl, MONTH_YEAR } from '../../utils/IntlFormat'
import CalendarDayCell, {
  WeekdayHeader,
} from '../Chores/components/CalendarDayCell'
import {
  dayKey,
  normalizeWeekStart,
  pageSlideSx,
  startOfWeek,
  useSwipePaging,
  useToday,
  weekdayNames,
} from '../Chores/components/calendarUtils'
import MonthYearPicker from '../Chores/components/MonthYearPicker'

// Six rows always, so paging through months doesn't move what is below.
const WEEKS = 6
const NEAR_WEEKS = 2
const NO_BUSY_MONTHS = new Set()

const ARROW_STEPS = {
  ArrowDown: 7,
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
}

const monthOf = date => moment(date).startOf('month')

/**
 * Picks one day. It starts as this week and the next, where most due dates
 * land, and opens into the whole month once you look any further. A swipe pages
 * it like the arrows do. `value` and the day given to `onChange` are
 * `YYYY-MM-DD` strings, or null for none. Days before `min` can't be picked.
 * Without a value it opens on this week, or on the month of `openAt`.
 */
const DueCalendar = ({ min, onChange, openAt, value }) => {
  const { t } = useTranslation('chores')
  const { firstDayOfWeek } = useLocalization()
  const weekStart = normalizeWeekStart(firstDayOfWeek)
  const today = useToday()

  const nearStart = startOfWeek(today, weekStart)
  const nearEnd = moment(nearStart).add(NEAR_WEEKS * 7 - 1, 'days')
  const isNear = day => day.isBetween(nearStart, nearEnd, 'day', '[]')
  // The month this week ends in always has both weeks among its six rows.
  const nearMonth = monthOf(moment(nearStart).add(6, 'days'))

  // The month on show, or null for just the near weeks. An overdue date still
  // starts there: it is being moved to a day ahead.
  const [month, setMonth] = useState(() => {
    const start = value ?? openAt
    return start && moment(start).isAfter(nearEnd, 'day')
      ? monthOf(start)
      : null
  })
  const expanded = month !== null
  const shownMonth = month ?? nearMonth

  // A date chosen elsewhere is brought into view. Adjusted while rendering, so
  // the old month never paints first.
  const [shownValue, setShownValue] = useState(value)
  if (shownValue !== value) {
    setShownValue(value)
    if (value) {
      const day = moment(value)
      if (expanded ? !day.isSame(month, 'month') : !isNear(day)) {
        setMonth(monthOf(day))
      }
    }
  }

  // Which way the month last went. Each page gets a new `id`, which restarts
  // the slide; opening the month keeps it, so the rows can grow instead.
  const [slide, setSlide] = useState({ direction: 0, id: 0 })

  const page = offset => {
    if (expanded) {
      setSlide(prev => ({ direction: offset, id: prev.id + 1 }))
      setMonth(moment(month).add(offset, 'months'))
      return
    }
    // The first step shows the rest of the month, unless there is none left
    // that way.
    const edge =
      offset > 0
        ? moment(nearEnd).add(1, 'day')
        : moment(nearStart).subtract(1, 'day')
    setMonth(monthOf(edge))
  }
  const swipeHandlers = useSwipePaging(page)

  const gridStart = startOfWeek(shownMonth, weekStart)
  const weeks = Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) =>
      moment(gridStart).add(week * 7 + day, 'days'),
    ),
  )
  const isVisible = day =>
    expanded
      ? day.isBetween(weeks[0][0], weeks[WEEKS - 1][6], 'day', '[]')
      : isNear(day)

  // One day can be reached with Tab; the arrow keys go on from there.
  const canPick = day => !min || dayKey(day) >= min
  const tabStop = dayKey(
    [value && moment(value), today, min && moment(min)].find(
      day => day && isVisible(day) && canPick(day),
    ) || shownMonth,
  )

  const gridRef = useRef(null)
  const focusAfterMove = useRef(false)
  useEffect(() => {
    if (!focusAfterMove.current) return
    focusAfterMove.current = false
    gridRef.current
      ?.querySelector(`[data-day="${value}"]`)
      ?.focus({ preventScroll: true })
  }, [value])

  const handleKeyDown = event => {
    let step = ARROW_STEPS[event.key]
    const from = event.target.closest('[data-day]')?.dataset.day
    if (!step || !from) return
    if (Math.abs(step) === 1 && document.documentElement.dir === 'rtl') {
      step = -step
    }
    event.preventDefault()
    const next = moment(from).add(step, 'days')
    if (!canPick(next)) return
    focusAfterMove.current = true
    onChange(dayKey(next))
  }

  return (
    <Box>
      <Box sx={{ alignItems: 'center', display: 'flex', minHeight: 44 }}>
        <Box aria-live='polite' sx={{ display: 'flex', flex: 1, minWidth: 0 }}>
          <MonthYearPicker
            asModal
            busyMonths={NO_BUSY_MONTHS}
            label={formatIntl(shownMonth, MONTH_YEAR)}
            onPick={setMonth}
            shown={shownMonth}
            today={today}
          />
        </Box>
        <IconButton
          variant='plain'
          color='neutral'
          aria-label={t('calendarView.previousMonth')}
          onClick={() => page(-1)}
        >
          <ChevronLeft className='rtl-flip' />
        </IconButton>
        <IconButton
          variant='plain'
          color='neutral'
          aria-label={t('calendarView.nextMonth')}
          onClick={() => page(1)}
        >
          <ChevronRight className='rtl-flip' />
        </IconButton>
      </Box>

      <Box
        ref={gridRef}
        onKeyDown={handleKeyDown}
        {...swipeHandlers}
        sx={{ overflow: 'hidden', touchAction: 'pan-y' }}
      >
        <WeekdayHeader weekdays={weekdayNames(weekStart)} />

        <Box
          key={slide.id}
          sx={slide.id > 0 ? pageSlideSx(slide.direction) : undefined}
        >
          {weeks.map((days, index) => {
            const open = expanded || isNear(days[0])
            return (
              // Keyed by position: rows stay put and only their height moves.
              <Box
                key={index}
                sx={{
                  display: 'grid',
                  gridTemplateRows: open ? '1fr' : '0fr',
                  opacity: open ? 1 : 0,
                  transition: ['grid-template-rows', 'opacity']
                    .map(name => `${name} ${MOTION.modal}ms ${MOTION.easeOut}`)
                    .join(', '),
                  visibility: open ? 'visible' : 'hidden',
                  '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none',
                  },
                }}
              >
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    minHeight: 0,
                    overflow: 'hidden',
                  }}
                >
                  {days.map(day => {
                    const key = dayKey(day)
                    return (
                      <CalendarDayCell
                        key={key}
                        count={0}
                        day={day}
                        disabled={!canPick(day)}
                        // Two weeks across a month's end are equally near.
                        inMonth={!expanded || day.isSame(shownMonth, 'month')}
                        isSelected={key === value}
                        isTabStop={key === tabStop}
                        onPick={() => onChange(key)}
                        today={today}
                      />
                    )
                  })}
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>
    </Box>
  )
}

DueCalendar.propTypes = {
  min: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  openAt: PropTypes.string,
  value: PropTypes.string,
}

export default DueCalendar
