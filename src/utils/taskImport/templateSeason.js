import moment from 'moment'

import { visibleTaskIndexes } from '../../data/taskTemplates.js'
import { firstInSeason, isInSeason, withBounds } from '../RepeatBounds.js'
import { firstMatchingDay, MONTHS } from '../RepeatPattern.js'

// Only newly visible jobs are preselected. Toggling back restores the
// previous dates and selection without checking a task someone excluded.
export function changeSeason(template, setup, season) {
  if (Boolean(season) === Boolean(setup.season)) return { season }
  const visible = visibleTaskIndexes(template, setup.enabled, season)
  const selected = setup.selected.filter(index => visible.includes(index))
  if (season) {
    const extra = visible.filter(
      index => template.document.tasks[index].seasonOnly,
    )
    return {
      season,
      selected: [...selected, ...(setup.savedSeasonTasks ?? extra)],
    }
  }
  return {
    season: null,
    savedSeason: setup.season,
    selected,
    savedSeasonTasks: setup.selected.filter(index => !visible.includes(index)),
  }
}

// The recurring school night belongs to the following school day, including
// the evening before the term starts. Use a leap year for month/day arithmetic.
const previousDay = value =>
  moment(`2000-${value}`).locale('en').subtract(1, 'day').format('MM-DD')

export function taskSeason(season, offset) {
  if (offset !== -1) return season
  // A fixed month/day cannot express two different eves of March 1.
  // Include both so a non-leap year never skips the first school night.
  return {
    start: season.start === '03-01' ? '02-28' : previousDay(season.start),
    end: previousDay(season.end),
  }
}

// Opening and closing jobs happen once on a calendar date. A yearly interval
// counted from today would keep the month in which the routine was imported.
export function seasonalRepeat(repeat, season, timing) {
  if (timing === 'start' || timing === 'end') {
    const [month, day] = season[timing].split('-').map(Number)
    return {
      frequencyType: 'day_of_the_month',
      frequency: day,
      frequencyMetadata: { months: [MONTHS[month - 1]] },
    }
  }
  if (timing === 'always') return repeat
  return {
    ...repeat,
    frequencyMetadata: withBounds(repeat.frequencyMetadata, { season }),
  }
}

// With no weekday to preserve, anchor a new interval at opening time.
// Counting six months from an arbitrary import date could miss every season.
export function intervalStart(repeat, earliest, suggested) {
  const season = repeat.frequencyMetadata?.scheduleBounds?.activePeriod
  if (season?.type !== 'seasonal') return suggested
  if (!isInSeason(earliest, season))
    return firstMatchingDay(seasonalRepeat(repeat, season, 'start'), earliest)
  return isInSeason(suggested, season) ? suggested : earliest
}

export function applySeasonDates(tasks, errors) {
  return tasks.map(task => {
    if (!task.dueDate) return task
    const season = task.repeat?.frequencyMetadata?.scheduleBounds?.activePeriod
    if (season?.type !== 'seasonal') return task
    const first = firstInSeason(task.repeat, task.dueDate, season)
    if (!first) {
      errors.push({ rowId: task.rowId, title: task.title, code: 'errSeason' })
      return { ...task, dueDate: null }
    }
    return { ...task, dueDate: first.toISOString() }
  })
}
