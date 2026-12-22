// For text that is edited where it is read, in a contentEditable element.

export const toSingleLine = text => text.replace(/\s+/g, ' ').trim()

export const pasteAsSingleLine = event => {
  event.preventDefault()
  const text = event.clipboardData.getData('text/plain').replace(/\s+/g, ' ')
  // Deprecated, but the only way to insert text that Undo can take back.
  document.execCommand('insertText', false, text)
}
