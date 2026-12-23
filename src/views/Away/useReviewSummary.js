import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { AWAY_ACTION, groupByOutcome } from '../../utils/Away'

// More names than this stop being a summary.
const MAX_NAMES = 2

/** "5 tasks go to Sara, 8 will wait". Empty when nothing is affected. */
export const useReviewSummary = (tasks, meId, members) => {
  const { t } = useTranslation('common')
  const { language } = useLocalization()
  const groups = groupByOutcome(tasks)
  const covers = groups.filter(group => group.action === AWAY_ACTION.COVER)
  const countOf = action =>
    groups.find(group => group.action === action)?.tasks.length ?? 0

  // Only the first part says "tasks"; the rest follow from it.
  const parts = []
  const add = (first, other, options) =>
    parts.push(parts.length === 0 ? first(options) : other(options))

  if (covers.length > MAX_NAMES) {
    parts.push(
      t('away.review.summary.othersFirst', {
        count: covers.reduce((sum, group) => sum + group.tasks.length, 0),
      }),
    )
  } else {
    for (const { coverUserId, tasks: covered } of covers) {
      const count = covered.length
      if (coverUserId === meId) {
        add(
          options => t('away.review.summary.coverYouFirst', options),
          options => t('away.review.summary.coverYou', options),
          { count },
        )
      } else {
        const person = members.find(member => member.userId === coverUserId)
        add(
          options => t('away.review.summary.coverFirst', options),
          options => t('away.review.summary.cover', options),
          { count, name: person?.displayName ?? '' },
        )
      }
    }
  }
  const waiting = countOf(AWAY_ACTION.WAIT)
  if (waiting > 0) {
    add(
      options => t('away.review.summary.waitFirst', options),
      options => t('away.review.summary.wait', options),
      { count: waiting },
    )
  }
  const kept = countOf(AWAY_ACTION.KEEP)
  if (kept > 0) {
    add(
      options => t('away.review.summary.keepFirst', options),
      options => t('away.review.summary.keep', options),
      { count: kept },
    )
  }
  // Commas as the language writes them, with no "and" to make it longer.
  return new Intl.ListFormat(language, { style: 'short', type: 'unit' }).format(
    parts,
  )
}
