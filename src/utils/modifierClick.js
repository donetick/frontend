/**
 * For a task's onClickCapture: Cmd/Ctrl+click selects it, Shift+click a range.
 * `onModifierClick` gets whether it was a range.
 *
 * Captured, so holding a key selects the task wherever it is clicked,
 * even on its buttons. Links keep the browser's own Cmd/Ctrl+click.
 */
export const captureModifierClick = (event, onModifierClick) => {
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

/** For mousedown: Shift+click would also highlight the text in between. */
export const preventRangeHighlight = (event, onModifierClick) => {
  if (onModifierClick && event.shiftKey) event.preventDefault()
}
