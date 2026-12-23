import { useTranslation } from 'react-i18next'

import { useThings } from './useThings'

/** "When Dishwasher loads is at least 30". */
export const describeTrigger = (thing, trigger, t) =>
  // Text and boolean Things save no condition; they simply match the state.
  t(`taskEditor.conditionSummary.${trigger.condition || 'eq'}`, {
    name: thing.name,
    value:
      thing.type === 'boolean'
        ? t(
            `thing.${trigger.triggerState === 'true' ? 'boolTrue' : 'boolFalse'}`,
          )
        : trigger.triggerState,
  })

/** What a task waits for, or null when that isn't a Thing or isn't known. */
export const useTriggerText = task => {
  const { t } = useTranslation('chores')
  const trigger = task.thingChore
  const { data: things } = useThings({ enabled: Boolean(trigger?.thingId) })
  const thing = things?.find(item => item.id === trigger?.thingId)
  return thing ? describeTrigger(thing, trigger, t) : null
}
