import { Box } from '@mui/joy'
import Quill from 'quill'
import { useLayoutEffect, useRef, useState } from 'react'

import { richTextFrameSx } from './richTextSx'
import RichTextToolbar from './RichTextToolbar'
import { isBlankRichText, toStoredHtml } from './richTextValue'
import { quillHostSx, serialize, useQuill } from './useQuill'

// Document index of the character under a screen point, or null.
const indexFromPoint = (quill, point) => {
  if (!point) return null
  let node
  let offset
  if (document.caretPositionFromPoint) {
    const caret = document.caretPositionFromPoint(point.x, point.y)
    node = caret?.offsetNode
    offset = caret?.offset
  } else {
    const caret = document.caretRangeFromPoint?.(point.x, point.y)
    node = caret?.startContainer
    offset = caret?.startOffset
  }
  if (node?.nodeType !== Node.TEXT_NODE || !quill.root.contains(node)) {
    return null
  }
  const blot = Quill.find(node, true)
  return blot ? quill.getIndex(blot) + offset : null
}

/**
 * Rich text that is edited where it is read: same type, no form field around
 * it. Saving is explicit because links and images move focus out of the text.
 *
 * `value` is the stored HTML, `displayHtml` the same HTML with image srcs that
 * load right now. `caretPoint` is where the reader tapped to start editing.
 * `onSave` resolves true once saved.
 */
const InlineRichTextEditor = ({
  ariaLabel,
  caretPoint,
  displayHtml,
  entityId,
  entityType,
  onCancel,
  onSave,
  placeholder,
  value,
}) => {
  const initialContentsRef = useRef('')
  const [saving, setSaving] = useState(false)
  const { formats, hostRef, pickImage, quillRef, uploading } = useQuill({
    ariaLabel,
    entityId,
    entityType,
    initialHtml: displayHtml,
    placeholder,
  })

  // Runs after useQuill's own layout effect has created the editor.
  useLayoutEffect(() => {
    const quill = quillRef.current
    initialContentsRef.current = serialize(quill)
    const end = quill.getLength() - 1
    const index = indexFromPoint(quill, caretPoint)
    quill.root.focus({ preventScroll: index !== null })
    quill.setSelection(Math.min(index ?? end, end), 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const isDirty = () =>
    serialize(quillRef.current) !== initialContentsRef.current

  const save = async () => {
    if (saving || uploading) return
    if (!isDirty()) {
      onCancel()
      return
    }
    const html = toStoredHtml(quillRef.current.root, value)
    setSaving(true)
    quillRef.current.disable()
    const saved = await onSave(isBlankRichText(html) ? '' : html)
    // Still mounted only when the save failed: hand the draft back.
    if (!saved) {
      quillRef.current?.enable()
      setSaving(false)
    }
  }

  const handleKeyDown = event => {
    if (event.nativeEvent.isComposing) return
    const isSave = event.key === 'Enter' && (event.metaKey || event.ctrlKey)
    if (!isSave && event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    if (isSave) save()
    // Esc never throws away writing; that takes the Cancel button.
    else if (!saving && !isDirty()) onCancel()
  }

  return (
    <Box
      sx={{
        ...richTextFrameSx,
        boxShadow: theme =>
          `0 0 0 1px ${theme.vars.palette.neutral.outlinedBorder}`,
      }}
    >
      <Box ref={hostRef} onKeyDownCapture={handleKeyDown} sx={quillHostSx} />
      <RichTextToolbar
        formats={formats}
        getQuill={() => quillRef.current}
        onCancel={onCancel}
        onPickImage={pickImage}
        onSave={save}
        saving={saving}
        uploading={uploading}
      />
    </Box>
  )
}

export default InlineRichTextEditor
