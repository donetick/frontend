import { Box, FormHelperText, Typography } from '@mui/joy'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const toName = text => text.replace(/\s+/g, ' ').trim()

/**
 * The heading is the editor: the same element is read and typed in, so tapping
 * it only adds a caret where you tapped. Enter or tapping away saves, Esc
 * cancels.
 *
 * `value` is the raw name, `children` the text the heading shows. They differ
 * when the name holds a link, which is only visible while editing.
 */
const EditableTitle = ({ children, level, onSave, value }) => {
  const { t } = useTranslation('chores')
  const ref = useRef(null)
  const [nameMissing, setNameMissing] = useState(false)
  const editable = Boolean(onSave)

  // The browser owns the text while it is being edited, so React never renders
  // it as children.
  useLayoutEffect(() => {
    const node = ref.current
    if (node && node !== document.activeElement) node.textContent = children
  }, [children, editable, value])

  const handleFocus = () => {
    const node = ref.current
    if (children === value || node.textContent !== children) return
    // Changing the text node rather than replacing it keeps the caret.
    if (node.firstChild) node.firstChild.data = value
    else node.textContent = value
  }

  const handleBlur = async () => {
    const node = ref.current
    const draft = toName(node.textContent)
    setNameMissing(false)
    if (draft === '' || draft === toName(value)) {
      node.textContent = children
      return
    }
    node.textContent = draft
    const saved = await onSave(draft)
    // Hand the draft back, unless the reader has moved on to something else.
    if (
      !saved &&
      ref.current &&
      (document.activeElement === document.body || !document.activeElement)
    ) {
      ref.current.textContent = draft
      ref.current.focus()
      window.getSelection().selectAllChildren(ref.current)
      window.getSelection().collapseToEnd()
    }
  }

  const handleKeyDown = event => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (toName(ref.current.textContent) === '') setNameMissing(true)
      else ref.current.blur()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      ref.current.textContent = value
      ref.current.blur()
    }
  }

  const handleInput = () => {
    const node = ref.current
    // Some browsers leave a <br> behind, which would hide the placeholder.
    if (node.textContent === '') node.replaceChildren()
    else setNameMissing(false)
  }

  const handlePaste = event => {
    event.preventDefault()
    const text = event.clipboardData.getData('text/plain').replace(/\s+/g, ' ')
    // Deprecated, but the only way to insert text that Undo can take back.
    document.execCommand('insertText', false, text)
  }

  if (!editable) {
    return (
      <Typography
        level={level}
        component='h1'
        sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
      >
        {children}
      </Typography>
    )
  }

  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography level={level} component='h1'>
        <Box
          ref={ref}
          component='span'
          role='textbox'
          contentEditable='plaintext-only'
          suppressContentEditableWarning
          aria-label={t('choreView.editTitle')}
          aria-invalid={nameMissing || undefined}
          aria-describedby={nameMissing ? 'task-title-error' : undefined}
          data-placeholder={t('choreView.titlePlaceholder')}
          enterKeyHint='done'
          onBlur={handleBlur}
          onFocus={handleFocus}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          sx={{
            // Bleeds into the gutter so the text stays aligned with the page.
            borderRadius: 'sm',
            cursor: 'text',
            display: 'block',
            minHeight: '1lh',
            mx: -1,
            my: -0.5,
            outline: 'none',
            overflowWrap: 'anywhere',
            px: 1,
            py: 0.5,
            // Keeps typed spaces as plain spaces.
            whiteSpace: 'pre-wrap',
            // The same tint for both, so a click changes nothing but the caret.
            '&:focus': { bgcolor: 'background.level1' },
            '@media (hover: hover)': {
              '&:hover': { bgcolor: 'background.level1' },
            },
            '&:empty::before': {
              color: 'text.tertiary',
              content: 'attr(data-placeholder)',
              pointerEvents: 'none',
              position: 'absolute',
            },
          }}
        />
      </Typography>
      {nameMissing && (
        <FormHelperText
          id='task-title-error'
          role='alert'
          sx={{ color: 'danger.plainColor', mt: 1 }}
        >
          {t('choreView.titleRequired')}
        </FormHelperText>
      )}
    </Box>
  )
}

export default EditableTitle
