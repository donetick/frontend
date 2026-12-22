import './ChoreSwipeableItem.css'

import { SwipeableListItem } from '@meauxt/react-swipeable-list'
import { Box } from '@mui/joy'
import PropTypes from 'prop-types'
import { useRef } from 'react'

import { useLongPress } from '../../../hooks/useLongPress'
import { openAtPointer } from '../../../utils/contextMenuAnchor'
import { hapticLight } from '../../../utils/Haptics'
import { canCommitSwipe } from '../../../utils/SwipeActions'

// The point past which releasing commits the full-swipe action. Exported so
// the lists that own the gesture and the haptic that announces it can't drift
// apart — pass it as the SwipeableList `threshold`.
export const SWIPE_COMMIT_THRESHOLD = 0.8
const COMMIT_PROGRESS = SWIPE_COMMIT_THRESHOLD * 100

/**
 * One swipeable row. Owns the press-and-hold gesture (multi-select), which
 * can't live in the render loop because it needs a hook.
 */
const ChoreSwipeableItem = ({
  children,
  leadingActions,
  longPressEnabled,
  onClick,
  onLongPress,
  onModifierClick,
  // Right-click: gets an anchor at the pointer
  onOpenContextMenu,
  trailingActions,
  // SwipeableList clones its children to inject list-level config
  // (listType, fullSwipe, thresholds…), so it has to be passed through.
  ...listProps
}) => {
  const { cancel: cancelLongPress, handlers: longPressHandlers } = useLongPress(
    onLongPress,
    { enabled: longPressEnabled },
  )

  // Crossing the commit threshold is the one moment during the drag that
  // changes what releasing will do, so it's the moment that earns a tick.
  const committedRef = useRef(false)
  const fullSwipe = canCommitSwipe({
    ...listProps,
    leadingActions,
    trailingActions,
  })

  // The swipe list owns the gesture the moment it recognizes a drag — a hold
  // that turned into a swipe must not also open multi-select.
  const handleSwipeStart = () => {
    cancelLongPress()
    committedRef.current = false
  }

  const handleSwipeProgress = progress => {
    cancelLongPress()
    const committed = fullSwipe && progress >= COMMIT_PROGRESS
    if (committed !== committedRef.current) {
      committedRef.current = committed
      if (committed) hapticLight()
    }
  }

  // Captured, so holding a key selects the task wherever it is clicked, even on
  // its buttons. Links keep the browser's own Cmd/Ctrl+click.
  const handleClickCapture = event => {
    longPressHandlers.onClickCapture(event)
    if (event.isPropagationStopped() || !onModifierClick) return
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) return
    if (event.target.closest('a[href]')) return
    event.preventDefault()
    event.stopPropagation()
    const isRange = event.shiftKey
    // The browser restores a checkbox after a cancelled click. Selecting before
    // that would leave it showing the old state.
    setTimeout(() => onModifierClick(isRange))
  }

  const handleContextMenu = event => {
    longPressHandlers.onContextMenu(event)
    if (event.defaultPrevented || !onOpenContextMenu) return
    openAtPointer(event, onOpenContextMenu)
    // The swipe list drags on any mouse button. Let go of the row, or moving on
    // to the menu with the button still down would swipe it.
    window.dispatchEvent(new MouseEvent('mouseup'))
  }

  return (
    <SwipeableListItem
      {...listProps}
      fullSwipe={fullSwipe}
      leadingActions={leadingActions}
      trailingActions={trailingActions}
      onClick={onClick}
      onSwipeStart={handleSwipeStart}
      onSwipeProgress={handleSwipeProgress}
    >
      <Box
        {...longPressHandlers}
        onClickCapture={handleClickCapture}
        onContextMenu={handleContextMenu}
        // Shift+click would also highlight the text in between.
        onMouseDown={event => {
          if (onModifierClick && event.shiftKey) event.preventDefault()
        }}
        sx={{
          width: '100%',
          // Keep a long press from selecting the task text / popping the
          // native callout on mobile
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
        }}
      >
        {children}
      </Box>
    </SwipeableListItem>
  )
}

ChoreSwipeableItem.propTypes = {
  children: PropTypes.node,
  leadingActions: PropTypes.node,
  longPressEnabled: PropTypes.bool,
  onClick: PropTypes.func,
  onLongPress: PropTypes.func,
  onModifierClick: PropTypes.func,
  onOpenContextMenu: PropTypes.func,
  trailingActions: PropTypes.node,
}

export default ChoreSwipeableItem
