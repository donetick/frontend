import { Box, Button } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import InlineRichTextEditor from '../../components/richText/InlineRichTextEditor'
import { isBlankRichText } from '../../components/richText/richTextValue'
import TaskDescription from './TaskDescription'

// Tap the text to edit it in place. Without `onSave` it is read-only, and an
// empty description takes no space at all.
const EditableDescription = ({ choreId, onEditingChange, onSave, value }) => {
  const { t } = useTranslation('chores')
  // { displayHtml, caretPoint } while editing.
  const [session, setSession] = useState(null)
  const sectionRef = useRef(null)
  const wasEditing = useRef(false)
  const editing = session !== null

  useEffect(() => {
    onEditingChange?.(editing)
    if (wasEditing.current && !editing) {
      // Keyboard users land back on the control they came from.
      sectionRef.current
        ?.querySelector('[data-edit-description]')
        ?.focus({ preventScroll: true })
    }
    wasEditing.current = editing
  }, [editing, onEditingChange])

  // Switching tasks mid-edit unmounts this; don't leave the page in edit mode.
  useEffect(() => () => onEditingChange?.(false), [onEditingChange])

  const blank = isBlankRichText(value)
  if (blank && !onSave && !editing) return null

  let content
  if (editing) {
    content = (
      <InlineRichTextEditor
        ariaLabel={t('choreView.editDescription')}
        caretPoint={session.caretPoint}
        displayHtml={session.displayHtml}
        entityId={choreId}
        entityType='chore_description'
        placeholder={t('descriptionPlaceholder')}
        value={value}
        onCancel={() => setSession(null)}
        onSave={async html => {
          const saved = onSave ? await onSave(html) : false
          if (saved) setSession(null)
          return saved
        }}
      />
    )
  } else if (blank) {
    content = (
      <Button
        data-edit-description
        variant='plain'
        color='neutral'
        onClick={() => setSession({ displayHtml: '' })}
        sx={{ fontWeight: 'md', minHeight: 44, mx: -1, px: 1 }}
      >
        {t('choreView.addDescription')}
      </Button>
    )
  } else {
    content = (
      <TaskDescription
        choreId={choreId}
        value={value}
        onEdit={onSave ? setSession : undefined}
      />
    )
  }

  return (
    <Box ref={sectionRef} component='section' sx={{ mt: 2 }}>
      {content}
    </Box>
  )
}

export default EditableDescription
