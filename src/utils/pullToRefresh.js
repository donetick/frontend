// Distances are in px of indicator travel, after resistance.
export const PULL_THRESHOLD = 56
const PULL_LIMIT = 120
const PULL_RESISTANCE = 0.6

// Holding this long first means a drag or a long-press, not a pull. Matches the
// project board's touch drag delay, so the two can never both claim a finger.
export const PULL_MAX_HOLD_MS = 250
const DIRECTION_LOCK_PX = 8

// Screens that show synced data. Forms and settings stay out: an accidental
// pull there could refetch over something half-typed.
const REFRESHABLE_ROUTE =
  /^\/(?:|home|today|upcoming|my\/chores|chores(?:\/\d+(?:\/(?:history|timer))?)?|archived|activities|points|templates|(?:things|labels|projects|filters)(?:\/[^/]+)?)\/?$/

export const isRefreshableRoute = pathname => REFRESHABLE_ROUTE.test(pathname)

/** Follows the finger at first, then stiffens towards a hard limit. */
export const pullDistance = dy =>
  dy <= 0
    ? 0
    : PULL_LIMIT * (1 - Math.exp((-dy * PULL_RESISTANCE) / PULL_LIMIT))

/**
 * Reads a gesture that has not been claimed yet:
 * 'ignore' leaves it to the browser for good, 'wait' keeps native scrolling
 * from starting while the direction is still unclear, 'pull' takes it.
 */
export const classifyPull = ({ dx, dy, elapsed }) => {
  if (dy <= 0 || Math.abs(dx) >= dy) return 'ignore'
  if (dy < DIRECTION_LOCK_PX) return 'wait'
  return elapsed >= PULL_MAX_HOLD_MS ? 'ignore' : 'pull'
}

const OWN_GESTURE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="slider"]'

/** Whether a touch on `target` can only mean "pull the page". */
export const canPullFrom = (target, container) => {
  if (!(target instanceof Element)) return false
  // The blank space below a short page belongs to the document itself.
  if (target.contains(container)) return true
  // Modals, menus and sheets are portaled outside of the page.
  if (!container.contains(target) || target.closest(OWN_GESTURE_SELECTOR))
    return false

  for (
    let node = target;
    node && node !== container;
    node = node.parentElement
  ) {
    // A nested list that can still scroll up owns the gesture.
    if (node.scrollTop > 0) return false
    const { position, touchAction } = getComputedStyle(node)
    // Fixed: bottom nav, sidebar, floating bars. None: drag handles.
    if (position === 'fixed' || touchAction === 'none') return false
  }
  return true
}
