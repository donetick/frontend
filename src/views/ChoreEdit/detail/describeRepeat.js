import moment from 'moment'

import { getRecurrentChipText } from '../../../utils/ChoreCardHelpers'
import { getTaskKind, TASK_KIND } from '../../../utils/TaskDetail'
import { DAYS, sortWeekdays } from '../../../utils/WeekdayUtils'

const WEEKDAYS = DAYS.slice(0, 5)

/** Monday to Friday, every week. Typed repeats capitalise their day names. */
export const isEveryWeekday = ({
  frequencyMetadata: metadata,
  frequencyType: type,
}) =>
  type === 'days_of_the_week' &&
  metadata?.weekPattern !== 'week_of_month' &&
  sortWeekdays((metadata?.days || []).map(day => day.toLowerCase())).join() ===
    WEEKDAYS.join()

// Reads as a sentence next to the due date, where the cards' "Tue" would not.
export const describeRepeat = (chore, t) => {
  const { frequencyMetadata: metadata, frequencyType: type } = chore
  if (['daily', 'weekly', 'monthly', 'yearly', 'adaptive'].includes(type)) {
    return t(`taskPage.repeat.options.${type}`)
  }
  if (isEveryWeekday(chore)) return t('taskPage.repeat.options.weekdays')
  if (type === 'days_of_the_week' && metadata?.days?.length) {
    // One day has room for its whole name.
    const names = metadata.days.length === 1 ? 'days' : 'daysShort'
    const days = sortWeekdays(metadata.days.map(day => day.toLowerCase()))
      .map(day => t(`repeat.${names}.${day}`))
      .join(', ')
    if (metadata.weekPattern === 'week_of_month') {
      return t('taskPage.repeat.onMonthDays', {
        days,
        occurrences: (metadata.occurrences || [])
          .map(value =>
            t(
              `repeat.occurrence.${Number(value) === -1 ? 'last' : Number(value)}`,
            ),
          )
          .join(', '),
      })
    }
    if (metadata.days.length === 7) return t('taskPage.repeat.options.daily')
    if (metadata.days.length < 5) return t('taskPage.repeat.onDays', { days })
  }
  if (type === 'day_of_the_month' && metadata?.months?.length === 12) {
    return t('taskPage.repeat.presets.monthly', {
      day: moment.localeData().ordinal(chore.frequency),
    })
  }
  return getRecurrentChipText(chore)
}

/** How often a task comes back, whatever kind of task it is. */
export const describeSchedule = (chore, t) =>
  ({
    [TASK_KIND.ALWAYS]: () => t('taskEditor.alwaysAvailable'),
    [TASK_KIND.ONCE]: () => t('taskPage.repeat.never'),
    [TASK_KIND.REPEATING]: () => describeRepeat(chore, t),
    [TASK_KIND.TRIGGER]: () => t('taskEditor.triggeredByAThing'),
  })[getTaskKind(chore)]()
