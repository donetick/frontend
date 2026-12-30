import { useTranslation } from 'react-i18next'

import {
  getDueDateChipColor,
  getDueDateChipText,
} from '../../utils/ChoreCardHelpers'
import { formatIntl, WEEKDAY_MONTH_DAY } from '../../utils/IntlFormat'
import { useOnHoldText } from './useAwayText'

/** What a task card says about its date, and in which color. */
export const useDueChip = (chore, timeFormat) => {
  const { t } = useTranslation('chores')
  const onHold = useOnHoldText(chore)
  if (onHold) return { color: 'neutral', text: onHold }
  const date = chore.plannedFor ?? chore.nextDueDate
  const text = getDueDateChipText(date, chore, timeFormat)
  return {
    color: getDueDateChipColor(date, chore),
    text: chore.plannedFor
      ? t('catchUp.planned', { date: formatIntl(date, WEEKDAY_MONTH_DAY) })
      : text,
  }
}
