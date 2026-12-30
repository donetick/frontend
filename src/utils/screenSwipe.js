const DISTANCE = 56
// A quick flick counts too, however short: px per ms, past an accidental nudge.
const FLICK_DISTANCE = 16
const FLICK_VELOCITY = 0.3

/**
 * What a finished horizontal drag asks for: 'forward', 'back' or null.
 * Forward pulls the next screen in from the end side, so it is a drag to the
 * left, or to the right in right-to-left languages.
 */
export const readSwipe = ({ dx, elapsed, isRtl = false }) => {
  const distance = Math.abs(dx)
  const isSwipe =
    distance >= DISTANCE ||
    (distance >= FLICK_DISTANCE &&
      distance / Math.max(elapsed, 1) >= FLICK_VELOCITY)
  if (!isSwipe) return null
  return dx < 0 !== isRtl ? 'forward' : 'back'
}
