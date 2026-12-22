import { openAtPointer } from '../../../utils/contextMenuAnchor.js'
import {
  captureModifierClick,
  preventRangeHighlight,
} from '../../../utils/modifierClick.js'

const controlSelector =
  'button, input, textarea, select, a, [role="button"], [role="checkbox"], [role="menuitem"], [contenteditable="true"]'

// The sortable surface itself has role=button. Only nested controls should
// opt out of dragging, not the title or the card's own surface.
export const isNestedCardControl = event => {
  const control = event.target.closest(controlSelector)
  return Boolean(
    control &&
    control !== event.currentTarget &&
    event.currentTarget.contains(control),
  )
}

export const boardCardInteractions = ({
  isDragging,
  isMultiSelectMode,
  listeners,
  onModifierClick,
  onOpen,
  onOpenContextMenu,
  onSelectionToggle,
}) => ({
  onMouseDown: event => {
    if (!isMultiSelectMode && !isNestedCardControl(event))
      listeners?.onMouseDown?.(event)
    // After the drag listener, which skips events already prevented.
    preventRangeHighlight(event, onModifierClick)
  },
  onTouchStart: event => {
    if (!isMultiSelectMode && !isNestedCardControl(event))
      listeners?.onTouchStart?.(event)
  },
  onClickCapture: event => captureModifierClick(event, onModifierClick),
  onClick: event => {
    if (isDragging || isNestedCardControl(event)) return
    if (isMultiSelectMode) onSelectionToggle?.()
    else onOpen()
  },
  onKeyDown: event => {
    if (event.target !== event.currentTarget) return
    // Cmd/Ctrl+Enter completes the whole selection, this card included.
    if (isMultiSelectMode && (event.ctrlKey || event.metaKey)) return
    if (event.key === 'Enter' || (isMultiSelectMode && event.key === ' ')) {
      event.preventDefault()
      if (isDragging) return
      if (isMultiSelectMode) onSelectionToggle?.()
      else onOpen()
      return
    }
    if (!isMultiSelectMode) listeners?.onKeyDown?.(event)
  },
  onContextMenu: event => {
    if (!isMultiSelectMode && !isNestedCardControl(event))
      event.preventDefault()
    if (onOpenContextMenu && !isDragging)
      openAtPointer(event, onOpenContextMenu)
  },
})
