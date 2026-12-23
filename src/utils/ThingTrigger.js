// What makes a task due when a Thing changes. Numbers are compared, the other
// types only match, so those save no condition.

export const THING_CONDITIONS = ['gte', 'lte', 'eq', 'neq', 'gt', 'lt']

/** Where a trigger starts when its Thing is picked. */
export const startingTrigger = thing => ({
  condition: thing.type === 'number' ? 'gte' : '',
  thingId: thing.id,
  // A switch that is off can only be waited on to turn on. Other values are
  // left to fill in: any guess would look like a choice already made.
  triggerState: thing.type === 'boolean' ? String(thing.state !== 'true') : '',
})

/** The server compares whole numbers, so nothing else would ever match. */
export const isValidTrigger = (thing, trigger) => {
  if (!thing || !trigger || trigger.thingId !== thing.id) return false
  const state = String(trigger.triggerState ?? '')
  if (thing.type === 'boolean') return ['true', 'false'].includes(state)
  if (thing.type === 'number') {
    return /^-?\d+$/.test(state) && THING_CONDITIONS.includes(trigger.condition)
  }
  return state.trim() !== ''
}
