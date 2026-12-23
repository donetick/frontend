// For a menu opened with `openAtPointer`: below the pointer where it fits, then
// whichever side does.
export const POINTER_POSITION_MODIFIERS = [
  {
    name: 'flip',
    options: {
      fallbackPlacements: ['bottom-end', 'top-start', 'top-end'],
      padding: 12,
    },
  },
  {
    name: 'preventOverflow',
    options: { altAxis: true, padding: 12, tether: false },
  },
]

/**
 * Opens a menu where the pointer is, in place of the browser's own.
 *
 * `onOpen` gets a virtual element ActionMenu accepts as its `anchorEl`. Touch is
 * left alone, because a long press there already selects or drags the task, and
 * so are real links, whose browser menu has "Copy link" and the like.
 */
export const openAtPointer = (event, onOpen) => {
  if (event.nativeEvent?.pointerType === 'touch') return
  if (event.target.closest('a[href]')) return
  event.preventDefault()
  const { clientX, clientY, currentTarget } = event
  onOpen({
    contextElement: currentTarget,
    getBoundingClientRect: () => new DOMRect(clientX, clientY, 0, 0),
  })
}
