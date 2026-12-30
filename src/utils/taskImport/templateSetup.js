import moment from 'moment'

import {
  templateTaskTitle,
  visibleTaskIndexes,
} from '../../data/taskTemplates.js'
import { DEFAULT_TIME, firstMatchingDay } from '../TaskDraft.js'
import { DAYS, sortWeekdays } from '../WeekdayUtils.js'
import { resolveTaskImport } from './parseTaskImport.js'
import {
  applySeasonDates,
  intervalStart,
  seasonalRepeat,
  taskSeason,
} from './templateSeason.js'

const localTime = date => moment(date).locale('en').format('HH:mm:ss')
const defaultName = template => template.document.inputs[0].default

// What someone has changed about one template. Plain data, so the library can
// hold on to it while they go back and look at other templates.
export function createTemplateSetup(template) {
  return {
    names: [defaultName(template)],
    enabled: [],
    selected: visibleTaskIndexes(template),
    days: template.week?.days,
    repeats: {},
    season: null,
    timings: {},
    spread: template.rotation === 'split',
    times: {},
    subtasks: {},
    withDueDates: true,
    start: null,
    customTasks: [],
    nameAsLabel: false,
  }
}

// "Rotate the tires — Car" says nothing "Rotate the tires" doesn't. The name
// only earns its place when it tells two things apart or somebody typed it.
export function isTemplateNamed(template, { names }) {
  const name = names[0].trim()
  return names.length > 1 || (name !== '' && name !== defaultName(template))
}

export function hasNameConflict({ names }) {
  if (names.length === 1) return false
  const used = names.map(name => name.trim().toLowerCase())
  return used.includes('') || new Set(used).size !== used.length
}

export const templateTaskCount = ({ customTasks, names, selected }) =>
  (selected.length + customTasks.length) * names.length

// School bags and bins go out the evening before the chosen days.
// A per-task edit takes precedence over the routine's shared days.
function repeatOnDays(days, offset) {
  if (days.length === 7) return 'every day'
  const shifted = days.map(day => DAYS[(DAYS.indexOf(day) + offset + 7) % 7])
  return 'every ' + sortWeekdays(shifted).join(', ')
}

// Keep authoring metadata out of the portable task document. Row IDs also
// keep edits attached when optional groups are added or removed.
export function templateRows(template, setup) {
  const rows = visibleTaskIndexes(template, setup.enabled, setup.season).map(
    index => {
      const { capability, dayOffset, seasonOnly, time, timing, ...task } =
        template.document.tasks[index]
      return {
        id: `task-${index}`,
        index,
        dayOffset,
        timing,
        time,
        checked: setup.selected.includes(index),
        task: {
          ...task,
          title: templateTaskTitle(task),
          subtasks: setup.subtasks[index] ?? task.subtasks,
          repeat:
            setup.repeats[index] ??
            (dayOffset === undefined
              ? task.repeat
              : repeatOnDays(setup.days, dayOffset)),
        },
      }
    },
  )
  for (const { id, repeat, title } of setup.customTasks)
    rows.push({ id, checked: true, task: { repeat, title } })

  const startTime = setup.start ? localTime(setup.start) : null
  return rows.map(row => ({
    ...row,
    timing: setup.season
      ? (setup.timings[row.id] ?? row.timing ?? 'during')
      : null,
    time:
      setup.times[row.id] ??
      startTime ??
      row.time ??
      template.time ??
      DEFAULT_TIME,
  }))
}

export function resolveTemplateSetup(template, setup) {
  const chosen = templateRows(template, setup).filter(row => row.checked)
  const named = isTemplateNamed(template, setup)
  const resolved = resolveTaskImport({
    inputs: [],
    globalLabels: [],
    // Titles are final here; text people typed is never treated as a template.
    interpolate: false,
    errors: [],
    rows: setup.names.flatMap(value => {
      const name = value.trim()
      return chosen.map(({ task }) => {
        if (!named) return task
        return setup.nameAsLabel
          ? { ...task, labels: [name] }
          : { ...task, title: `${task.title} — ${name}` }
      })
    }),
  })
  // Only a complete resolution has a one-to-one mapping back to the rows.
  if (!resolved.errors.length) {
    resolved.tasks.forEach((task, index) => {
      const row = chosen[index % chosen.length]
      task.rowId = row.id
      task.time = row.time
      if (row.timing) {
        const season =
          row.timing === 'during'
            ? taskSeason(setup.season, row.dayOffset)
            : setup.season
        task.repeat = seasonalRepeat(task.repeat, season, row.timing)
      }
    })
  }
  return resolved
}

const atTime = (day, time) => {
  const [hour, minute, second = 0] = time.split(':').map(Number)
  return moment(day).set({ hour, minute, second, millisecond: 0 }).toISOString()
}

// A chosen date starts the whole list, aligned to any specified weekdays.
// Otherwise daily and weekday tasks start at the next available local time.
// Longer intervals start one interval out, so a year's upkeep isn't due today.
export function scheduleTasks(
  tasks,
  { now = new Date(), start = null, times = {}, withDueDates = false } = {},
) {
  return tasks.map(task => {
    if (task.dueDate || !task.repeat) return task
    const { frequency, frequencyMetadata, frequencyType } = task.repeat
    const time =
      times[task.rowId] ??
      (start ? localTime(start) : (task.time ?? DEFAULT_TIME))
    if (!start && !withDueDates) {
      return {
        ...task,
        repeat: {
          ...task.repeat,
          frequencyMetadata: { ...frequencyMetadata, time: atTime(now, time) },
        },
      }
    }
    const interval = frequencyType === 'interval'
    const earliest = moment(start ?? now)
    if (!start && moment(atTime(earliest, time)).isSameOrBefore(now))
      earliest.add(1, 'day')
    const wait =
      !start &&
      interval &&
      (frequency !== 1 || frequencyMetadata.unit !== 'days')
    const day = interval
      ? intervalStart(
          task.repeat,
          earliest,
          wait ? moment(now).add(frequency, frequencyMetadata.unit) : earliest,
        )
      : firstMatchingDay(task.repeat, earliest)
    return { ...task, dueDate: atTime(day, time) }
  })
}

// Preview and creation use the same first occurrences, including overrides.
// A reminder always needs a date, even if the routine was initially undated.
export function prepareTemplateSetup(
  template,
  setup,
  { now, reminders = [] } = {},
) {
  const resolved = resolveTemplateSetup(template, setup)
  const scheduled = scheduleTasks(resolved.tasks, {
    now,
    start: setup.start,
    times: setup.times,
    withDueDates:
      setup.withDueDates || Boolean(setup.season) || reminders.length > 0,
  })
  return { ...resolved, tasks: applySeasonDates(scheduled, resolved.errors) }
}
