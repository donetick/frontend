import '../styles/selection.css'

const EDITABLE = 'input, textarea, [contenteditable]'

const isUnselectable = node => {
  const style = getComputedStyle(node)
  return (style.userSelect || style.webkitUserSelect) === 'none'
}

/**
 * Selects everything in `element`, labels included. Chrome drops a selection
 * that starts in editable text inside an unselectable page, so the whole page
 * is selectable until the next press.
 */
export const selectAllIn = element => {
  const { body } = document
  body.setAttribute('data-select-all', '')
  window.getSelection().selectAllChildren(element)
  document.addEventListener(
    'pointerdown',
    () => body.removeAttribute('data-select-all'),
    { capture: true, once: true },
  )
}

// Pressing unselectable text leaves the old highlight behind, so clear it as
// a press on ordinary text would. A press that was cancelled, such as on the
// formatting toolbar, means to keep it, and an editor looks after its own.
document.addEventListener('mousedown', event => {
  if (event.button !== 0 || event.defaultPrevented) return
  if (!(event.target instanceof Element)) return
  if (document.activeElement?.closest(EDITABLE)) return
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed) return
  if (isUnselectable(event.target)) selection.removeAllRanges()
})
