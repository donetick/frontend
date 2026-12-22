import { ChevronLeft, ChevronRight } from '@mui/icons-material'
import { Box, IconButton } from '@mui/joy'
import moment from 'moment'
import { useMemo, useState } from 'react'
import Calendar from 'react-calendar'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { getPriorityColor } from '../../utils/Colors'
import { useBusyMonths, useToday } from '../Chores/components/calendarUtils'
import MonthYearPicker from '../Chores/components/MonthYearPicker'
import styles from './Calendar.module.css'

const MAX_DOTS = 3

const priorityDot = chore => getPriorityColor(chore.priority)

/**
 * `getDotColor` colors one task's dot, `getLineColor` the line that stands for
 * a day with too many to dot. `value` makes the selected day controlled; null
 * means none.
 */
const CalendarMonthly = ({
  chores,
  getDotColor = priorityDot,
  getLineColor = dayChores => getDotColor(dayChores[0]),
  onDateChange,
  value,
}) => {
  const { t } = useTranslation('chores')
  const { firstDayOfWeek, language } = useLocalization()
  const calendarType =
    firstDayOfWeek === 1
      ? 'iso8601'
      : firstDayOfWeek === 6
        ? 'islamic'
        : 'gregory'

  const today = useToday()
  const busyMonths = useBusyMonths(chores)
  const [month, setMonth] = useState(() =>
    moment(value || undefined).startOf('month'),
  )
  const page = offset => setMonth(prev => moment(prev).add(offset, 'months'))

  const choresByDay = useMemo(() => {
    const days = new Map()
    chores.forEach(chore => {
      if (!chore.nextDueDate) return
      const day = new Date(chore.nextDueDate).toDateString()
      days.set(day, [...(days.get(day) || []), chore])
    })
    return days
  }, [chores])

  const tileContent = ({ date, view }) => {
    if (view !== 'month') return null
    const dayChores = choresByDay.get(date.toDateString()) || []
    return (
      <div className={styles.dotContainer}>
        {dayChores.length > MAX_DOTS ? (
          <span
            className={styles.dotWithLine}
            style={{ backgroundColor: getLineColor(dayChores) }}
          />
        ) : (
          dayChores.map(chore => (
            <span
              key={chore.id}
              className={styles.dot}
              style={{ backgroundColor: getDotColor(chore) }}
            />
          ))
        )}
      </div>
    )
  }

  return (
    <div className={styles.reactCalendar}>
      <Box
        sx={{ alignItems: 'center', display: 'flex', gap: 0.5, minHeight: 44 }}
      >
        <Box
          component='h2'
          aria-live='polite'
          sx={{ display: 'flex', flex: 1, m: 0, minWidth: 0 }}
        >
          <MonthYearPicker
            busyMonths={busyMonths}
            label={month.format('MMMM YYYY')}
            onPick={setMonth}
            shown={month}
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
      <Calendar
        // The header above is the one the other calendars use.
        showNavigation={false}
        activeStartDate={month.toDate()}
        // Picking a neighbouring month's day turns to that month.
        onActiveStartDateChange={({ activeStartDate }) =>
          setMonth(moment(activeStartDate).startOf('month'))
        }
        tileContent={tileContent}
        calendarType={calendarType}
        locale={language}
        value={value}
        onChange={date => onDateChange?.(new Date(date))}
      />
    </div>
  )
}

export default CalendarMonthly
