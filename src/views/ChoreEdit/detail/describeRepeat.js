import { getRecurrentChipText } from '../../../utils/ChoreCardHelpers'
import { sortWeekdays } from '../../../utils/WeekdayUtils'

// Reads as a sentence next to the due date, where the cards' "Tue" would not.
export const describeRepeat = (chore, t) => {
  const { frequencyMetadata: metadata, frequencyType: type } = chore
  if (['daily', 'weekly', 'monthly', 'yearly', 'adaptive'].includes(type)) {
    return t(`taskPage.repeat.options.${type}`)
  }
  if (type === 'days_of_the_week' && metadata?.days?.length) {
    const days = sortWeekdays(metadata.days)
      .map(day => t(`repeat.daysShort.${day}`))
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
  return getRecurrentChipText(chore)
}
