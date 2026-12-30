import moment from 'moment'

import { hasOwnTime } from '../../utils/StarterTyped'
import { describeRepeat } from '../ChoreEdit/detail/describeRepeat'

/** A due date as people say it: "Today at 6:00 PM", "Sunday at 9:00 AM". */
export const describeDue = (date, { fmt, t, withTime = true }) => {
  if (!date) return t('common:starterTasks.typed.noDate')
  const days = moment(date).startOf('day').diff(moment().startOf('day'), 'days')
  let day = fmt.date(date, 'll')
  if (days === 0) day = t('common:calendar.today')
  else if (days === 1) day = t('common:calendar.tomorrow')
  else if (days > 1 && days < 7) day = fmt.date(date, 'dddd')
  return withTime
    ? t('common:starterTasks.dayAtTime', { day, time: fmt.time(date) })
    : day
}

/** When a task is due and how often. `t` has to be the `chores` one. */
export const describeTask = (task, { fmt, t }) =>
  [
    describeDue(task.nextDueDate, { fmt, t, withTime: hasOwnTime(task) }),
    task.frequencyType !== 'once' && describeRepeat(task, t),
  ]
    .filter(Boolean)
    .join(' · ')
