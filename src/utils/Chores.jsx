import i18n from 'i18next'
import moment from 'moment'

import { TASK_COLOR } from './Colors.jsx'
import { formatIntl, MONTH_DAY } from './IntlFormat'
import { activeDueDate, isOnHold } from './TaskDates.js'

const LONG_DAY = { ...MONTH_DAY, weekday: 'long' }

export const priorityOrder = [1, 2, 3, 4, 0]
// ChoreGrouperOptions enum:
export const GROUPING_OPTIONS = Object.freeze({
  SMART: 'default',
  DUE_DATE: 'due_date',
  PRIORITY: 'priority',
  LABELS: 'labels',
  CREATED_DATE: 'created_date',
  UPDATED_DATE: 'updated_date',
})

export const ChoreHistoryStatus = Object.freeze({
  STARTED: 0,
  COMPLETED: 1,
  SKIPPED: 2,
  PENDING_APPROVAL: 3,
  REJECTED: 4,
  MISSED: 5,
  RESCHEDULED: 6,
})
export const ChoreStatus = Object.freeze({
  INACTIVE: 0,
  ACTIVE: 1,
  PAUSED: 2,
  PENDING_APPROVAL: 3,
})

const getDateGroupKey = dueDate =>
  moment(dueDate).startOf('day').format('YYYY-MM-DD')

const getDateGroupName = dateKey =>
  formatIntl(moment(dateKey, 'YYYY-MM-DD'), LONG_DAY)

const getDateGroupColor = dateKey => {
  const today = moment().startOf('day')
  const tomorrow = moment().add(1, 'day').startOf('day')
  const groupDate = moment(dateKey, 'YYYY-MM-DD')

  if (groupDate.isBefore(today)) {
    return TASK_COLOR.OVERDUE
  }
  if (groupDate.isSame(today)) {
    return TASK_COLOR.TODAY
  }
  if (groupDate.isSame(tomorrow)) {
    return TASK_COLOR.TOMORROW
  }
  if (groupDate.isBefore(moment(today).add(8, 'days'))) {
    return TASK_COLOR.NEXT_7_DAYS
  }
  if (groupDate.isSame(today, 'month')) {
    return TASK_COLOR.LATER_THIS_MONTH
  }
  return TASK_COLOR.FUTURE
}

const getPastDateGroupName = dateKey => {
  const today = moment().startOf('day')
  const groupDate = moment(dateKey, 'YYYY-MM-DD')
  if (groupDate.isSame(today)) return i18n.t('common:calendar.today')
  if (groupDate.isSame(moment(today).subtract(1, 'day')))
    return i18n.t('common:calendar.yesterday')
  return formatIntl(groupDate, LONG_DAY)
}

const getPastDateGroupColor = dateKey => {
  const today = moment().startOf('day')
  const groupDate = moment(dateKey, 'YYYY-MM-DD')
  if (groupDate.isSame(today)) return TASK_COLOR.TODAY
  if (groupDate.isSame(moment(today).subtract(1, 'day')))
    return TASK_COLOR.TOMORROW
  if (groupDate.isAfter(moment(today).subtract(8, 'days')))
    return TASK_COLOR.NEXT_7_DAYS
  if (groupDate.isSame(today, 'month')) return TASK_COLOR.LATER_THIS_MONTH
  return TASK_COLOR.FUTURE
}

const buildPastDateGroups = (chores, dateField) => {
  const groupedByDate = {}
  const anytime = []

  chores.forEach(chore => {
    const date =
      dateField === 'nextDueDate' ? activeDueDate(chore) : chore[dateField]
    if (!date) {
      anytime.push(chore)
      return
    }

    const dateKey = getDateGroupKey(date)
    if (!groupedByDate[dateKey]) {
      groupedByDate[dateKey] = []
    }
    groupedByDate[dateKey].push(chore)
  })

  const dateGroups = Object.keys(groupedByDate)
    .sort(
      (a, b) =>
        moment(a, 'YYYY-MM-DD').valueOf() - moment(b, 'YYYY-MM-DD').valueOf(),
    )
    .map(dateKey => ({
      name: getPastDateGroupName(dateKey),
      content: groupedByDate[dateKey],
      color: getPastDateGroupColor(dateKey),
    }))

  return { dateGroups, anytime }
}

// Tasks on hold are not due on any day, so they never join a date's group.
const onHoldGroup = chores => ({
  name: i18n.t('common:away.onHold'),
  content: chores,
  color: TASK_COLOR.ANYTIME,
  isOnHold: true,
})

const buildActualDateGroups = (chores, dateField = 'nextDueDate') => {
  const groupedByDate = {}
  const anytime = []
  const onHold = []

  chores.forEach(chore => {
    if (isOnHold(chore)) {
      onHold.push(chore)
      return
    }
    const date =
      dateField === 'nextDueDate' ? activeDueDate(chore) : chore[dateField]
    if (!date) {
      anytime.push(chore)
      return
    }

    const dateKey = getDateGroupKey(date)
    if (!groupedByDate[dateKey]) {
      groupedByDate[dateKey] = []
    }
    groupedByDate[dateKey].push(chore)
  })

  const dateGroups = Object.keys(groupedByDate)
    .sort(
      (a, b) =>
        moment(a, 'YYYY-MM-DD').valueOf() - moment(b, 'YYYY-MM-DD').valueOf(),
    )
    .map(dateKey => ({
      name: getDateGroupName(dateKey),
      content: groupedByDate[dateKey],
      color: getDateGroupColor(dateKey),
    }))

  return { dateGroups, anytime, onHold }
}

export const ChoresGrouper = (groupBy, chores, filter, direction = 'asc') => {
  if (filter) {
    chores = chores.filter(chore => filter(chore))
  } else {
    chores = [...chores]
  }

  // sort by priority then due date:
  chores.sort(ChoreSorter)
  var groups = []
  switch (groupBy) {
    case 'default': {
      // same as due_date but hide empty groups: and if status is 1 or 2 have seperated catigory as Started:
      var groupRaw = {
        PendingApproval: [],
        Started: [],
        Today: [],
        Tomorrow: [],
        'Next 7 Days': [],
        'Later This Month': [],
        Future: [],
        Overdue: [],
        OnHold: [],
        Anytime: [],
      }
      chores.forEach(chore => {
        if (chore.status === 1 || chore.status === 2) {
          groupRaw['Started'].push(chore)
        } else if (chore.status === 3) {
          groupRaw['PendingApproval'].push(chore)
        } else if (isOnHold(chore)) {
          groupRaw['OnHold'].push(chore)
        } else if (chore.nextDueDate === null) {
          groupRaw['Anytime'].push(chore)
        } else if (new Date(activeDueDate(chore)) < new Date()) {
          groupRaw['Overdue'].push(chore)
        } else if (
          new Date(activeDueDate(chore)).toDateString() ===
          new Date().toDateString()
        ) {
          groupRaw['Today'].push(chore)
        } else if (
          new Date(activeDueDate(chore)).toDateString() ===
          new Date(Date.now() + 24 * 60 * 60 * 1000).toDateString()
        ) {
          groupRaw['Tomorrow'].push(chore)
        } else if (
          new Date(activeDueDate(chore)) <
            new Date(Date.now() + 8 * 24 * 60 * 60 * 1000) &&
          new Date(activeDueDate(chore)) >
            new Date(Date.now() + 24 * 60 * 60 * 1000)
        ) {
          groupRaw['Next 7 Days'].push(chore)
        } else if (
          new Date(activeDueDate(chore)).getMonth() === new Date().getMonth() &&
          new Date(activeDueDate(chore)).getFullYear() ===
            new Date().getFullYear()
        ) {
          groupRaw['Later This Month'].push(chore)
        } else {
          groupRaw['Future'].push(chore)
        }
      })
      groups = []
      if (groupRaw['Started'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.started'),
          content: groupRaw['Started'],
          color: TASK_COLOR.STARTED,
        })
      }
      if (groupRaw['PendingApproval'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.pendingApproval'),
          content: groupRaw['PendingApproval'],
          color: TASK_COLOR.LATE,
        })
      }
      if (groupRaw['Overdue'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.overdue'),
          content: groupRaw['Overdue'],
          isOverdueGroup: true,
          color: TASK_COLOR.OVERDUE,
        })
      }
      if (groupRaw['Today'].length > 0) {
        groups.push({
          name: i18n.t('common:calendar.today'),
          content: groupRaw['Today'],
          color: TASK_COLOR.TODAY,
        })
      }
      if (groupRaw['Tomorrow'].length > 0) {
        groups.push({
          name: i18n.t('common:calendar.tomorrow'),
          content: groupRaw['Tomorrow'],
          color: TASK_COLOR.TOMORROW,
        })
      }
      if (groupRaw['Next 7 Days'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.next7Days'),
          content: groupRaw['Next 7 Days'],
          color: TASK_COLOR.NEXT_7_DAYS,
        })
      }
      if (groupRaw['Later This Month'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.laterThisMonth'),
          content: groupRaw['Later This Month'],
          color: TASK_COLOR.LATER_THIS_MONTH,
        })
      }
      if (groupRaw['Future'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.later'),
          content: groupRaw['Future'],
          color: TASK_COLOR.FUTURE,
        })
      }
      if (groupRaw['OnHold'].length > 0) {
        groups.push(onHoldGroup(groupRaw['OnHold']))
      }
      if (groupRaw['Anytime'].length > 0) {
        groups.push({
          name: i18n.t('chores:group.noDueDate'),
          content: groupRaw['Anytime'],
          color: TASK_COLOR.ANYTIME,
        })
      }
      break
    }

    case 'due_date': {
      var {
        anytime: dueAnytime,
        dateGroups: dueDateGroups,
        onHold: dueOnHold,
      } = buildActualDateGroups(chores)
      groups = [...dueDateGroups]
      if (dueOnHold.length > 0) groups.push(onHoldGroup(dueOnHold))
      if (dueAnytime.length > 0) {
        groups.push({
          name: i18n.t('chores:group.noDueDate'),
          content: dueAnytime,
          color: TASK_COLOR.ANYTIME,
        })
      }
      break
    }
    case 'created_date': {
      var { anytime: createdAnytime, dateGroups: createdDateGroups } =
        buildPastDateGroups(chores, 'createdAt')
      groups = [...createdDateGroups]
      if (createdAnytime.length > 0) {
        groups.push({
          name: i18n.t('chores:group.noDate'),
          content: createdAnytime,
          color: TASK_COLOR.ANYTIME,
        })
      }
      break
    }
    case 'updated_date': {
      var { anytime: updatedAnytime, dateGroups: updatedDateGroups } =
        buildPastDateGroups(chores, 'updatedAt')
      groups = [...updatedDateGroups]
      if (updatedAnytime.length > 0) {
        groups.push({
          name: i18n.t('chores:group.noDate'),
          content: updatedAnytime,
          color: TASK_COLOR.ANYTIME,
        })
      }
      break
    }
    case 'priority':
      groupRaw = {
        p1: [],
        p2: [],
        p3: [],
        p4: [],
        no_priority: [],
      }
      chores.forEach(chore => {
        switch (chore.priority) {
          case 1:
            groupRaw['p1'].push(chore)
            break
          case 2:
            groupRaw['p2'].push(chore)
            break
          case 3:
            groupRaw['p3'].push(chore)
            break
          case 4:
            groupRaw['p4'].push(chore)
            break
          default:
            groupRaw['no_priority'].push(chore)
            break
        }
      })
      groups = [
        {
          name: i18n.t('chores:group.priority', { level: 1 }),
          content: groupRaw['p1'],
          color: TASK_COLOR.PRIORITY_1,
        },
        {
          name: i18n.t('chores:group.priority', { level: 2 }),
          content: groupRaw['p2'],
          color: TASK_COLOR.PRIORITY_2,
        },
        {
          name: i18n.t('chores:group.priority', { level: 3 }),
          content: groupRaw['p3'],
          color: TASK_COLOR.PRIORITY_3,
        },
        {
          name: i18n.t('chores:group.priority', { level: 4 }),
          content: groupRaw['p4'],
          color: TASK_COLOR.PRIORITY_4,
        },
        {
          name: i18n.t('chores:taskEditor.noPriority'),
          content: groupRaw['no_priority'],
          color: TASK_COLOR.NO_PRIORITY,
        },
      ]
      break
    case 'labels':
      groupRaw = {}
      var labels = {}
      chores.forEach(chore => {
        chore.labelsV2.forEach(label => {
          labels[label.id] = label
          if (groupRaw[label.id] === undefined) {
            groupRaw[label.id] = []
          }
          groupRaw[label.id].push(chore)
        })
      })
      groups = Object.keys(groupRaw).map(key => {
        return {
          name: labels[key].name,
          content: groupRaw[key],
        }
      })
      groups.sort((a, b) => (a.name < b.name ? -1 : 1))
  }

  if (direction === 'desc' && groupBy !== 'default') {
    groups = [...groups].reverse()
  }

  return groups
}
export const ChoreSorter = (a, b) => {
  // Nothing to do about these yet, whatever their priority.
  if (isOnHold(a) !== isOnHold(b)) return isOnHold(a) ? 1 : -1

  const priorityA = priorityOrder.indexOf(a.priority)
  const priorityB = priorityOrder.indexOf(b.priority)
  if (priorityA !== priorityB) {
    return priorityA - priorityB
  }

  // Status sorting (0 > 1 > ... ascending order)
  if (a.status !== b.status) {
    return a.status - b.status
  }

  // Due date sorting (earlier dates first, null/undefined last)
  const dueA = activeDueDate(a)
  const dueB = activeDueDate(b)
  if (!dueA && !dueB) return 0
  if (!dueA) return 1
  if (!dueB) return -1

  return new Date(dueA) - new Date(dueB)
}
export const notInCompletionWindow = chore => {
  return (
    chore.completionWindow &&
    chore.completionWindow > -1 &&
    chore.nextDueDate &&
    moment() < moment(chore.nextDueDate).add(-chore.completionWindow, 'hours')
  )
}
export const ChoreFilters = userId => ({
  anyone: () => true,
  assigned_to_me: chore => {
    return chore.assignedTo && chore.assignedTo === userId
  },
  available_for_me: chore => {
    return chore.assignedTo === null || chore.assignedTo === userId
  },
  assigned_to_others: chore => {
    return chore.assignedTo && chore.assignedTo !== userId
  },
  assigned_to_me_tasks: chore => {
    return chore.assignedTo === userId
  },
  created_by_me: chore => {
    return chore.createdBy && chore.createdBy === userId
  },
})

// Project filter function - separate from ChoreFilters since it's independent
export const filterByProject = (chores, selectedProject) => {
  if (
    !selectedProject ||
    selectedProject === 'Default Project' ||
    selectedProject === 'default'
  ) {
    // Default project should show tasks without a project (projectId is null/undefined/empty)
    // Based on ChoreEdit.jsx, default projects save projectId as null
    return chores.filter(
      chore =>
        !chore.projectId || chore.projectId === null || chore.projectId === '',
    )
  }

  // For custom projects, match by project ID
  return chores.filter(chore => {
    // Match by project ID (this should be the primary way chores are linked to projects)
    return chore.projectId === selectedProject
  })
}
