const NON_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

/**
 * Whether the person is typing in this element, so editing keys such as
 * Cmd/Ctrl+A and Cmd/Ctrl+X belong to its text. Includes text edited in place
 * (contentEditable), like a task's title and steps.
 */
export const isTextField = element => {
  if (!element) return false
  if (element.isContentEditable || element.tagName === 'TEXTAREA') return true
  return element.tagName === 'INPUT' && !NON_TEXT_INPUTS.has(element.type)
}

/**
 * Whether a key press already belongs to something smaller than the page: a
 * text field, an open dialog or menu, or a handler that used it. Reads the
 * event's target, not the focus, which may have moved on by now.
 */
export const isKeyClaimed = event =>
  event.defaultPrevented ||
  isTextField(event.target) ||
  Boolean(
    event.target?.closest?.(
      '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
    ),
  )
