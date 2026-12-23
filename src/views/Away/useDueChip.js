import {
  getDueDateChipColor,
  getDueDateChipText,
} from '../../utils/ChoreCardHelpers'
import { useOnHoldText } from './useAwayText'

/** What a task card says about its date, and in which color. */
export const useDueChip = (chore, timeFormat) => {
  const onHold = useOnHoldText(chore)
  if (onHold) return { color: 'neutral', text: onHold }
  return {
    color: getDueDateChipColor(chore.nextDueDate, chore),
    text: getDueDateChipText(chore.nextDueDate, chore, timeFormat),
  }
}
