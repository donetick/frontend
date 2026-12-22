import moment from 'moment'

import {
  templateTaskTitle,
  visibleTaskIndexes,
} from '../../data/taskTemplates.js'
import { DEFAULT_TIME, firstMatchingDay } from '../TaskDraft.js'
import { resolveTaskImport } from './parseTaskImport.js'

const defaultName = template => template.document.inputs[0].default

// What someone has changed about one template. Plain data, so the library can
// hold on to it while they go back and look at other templates.
export function createTemplateSetup(template) {
  return {
    names: [defaultName(template)],
    enabled: [],
    selected: visibleTaskIndexes(template),
    repeats: {},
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

// Returns `{ tasks, errors }`, ready to create. Custom tasks are named like the
// template's own, so two cars never produce two identical tasks.
export function resolveTemplateSetup(template, setup) {
  const chosen = [
    ...template.document.tasks
      .map(({ capability, ...task }, index) => ({
        ...task,
        title: templateTaskTitle(task),
        repeat: setup.repeats[index] ?? task.repeat,
      }))
      .filter((_, index) => setup.selected.includes(index)),
    ...setup.customTasks.map(({ repeat, title }) => ({ repeat, title })),
  ]
  const named = isTemplateNamed(template, setup)
  return resolveTaskImport({
    inputs: [],
    globalLabels: [],
    // Titles are final here; text people typed is never treated as a template.
    interpolate: false,
    errors: [],
    rows: setup.names.flatMap(value => {
      const name = value.trim()
      if (!named) return chosen
      return chosen.map(task =>
        setup.nameAsLabel
          ? { ...task, labels: [name] }
          : { ...task, title: `${task.title} — ${name}` },
      )
    }),
  })
}

const atTime = (day, time) =>
  moment(`${moment(day).format('YYYY-MM-DD')}T${time}`).toISOString()

/**
 * Dates a template's tasks. With `start` they all begin then, weekday tasks on
 * the first of their days from there on. Without it they have no due date,
 * unless `withDueDates` asks for one: reminders count from a due date and the
 * server sends none without it. Those begin at their next repeat, as if just
 * done, so a template is not all due the day it is added.
 */
export const scheduleTasks = (
  tasks,
  { now = new Date(), start = null, withDueDates = false } = {},
) =>
  tasks.map(task => {
    if (task.dueDate || !task.repeat) return task
    const { frequency, frequencyMetadata, frequencyType } = task.repeat
    const isInterval = frequencyType === 'interval'
    if (start) {
      const day = isInterval ? start : firstMatchingDay(task.repeat, start)
      const time = moment(start).format('HH:mm:ss')
      return { ...task, dueDate: atTime(day, time) }
    }
    if (withDueDates) {
      const day = isInterval
        ? moment(now).add(frequency, frequencyMetadata.unit)
        : firstMatchingDay(task.repeat, moment(now).add(1, 'day'))
      return { ...task, dueDate: atTime(day, DEFAULT_TIME) }
    }
    // Later repeats would otherwise land at whatever time it is right now.
    const time = atTime(now, DEFAULT_TIME)
    return {
      ...task,
      repeat: {
        ...task.repeat,
        frequencyMetadata: { ...frequencyMetadata, time },
      },
    }
  })
