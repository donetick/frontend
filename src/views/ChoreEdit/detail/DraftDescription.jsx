import { Button } from '@mui/joy'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import RichTextField from '../../components/richText/RichTextField'
import { isBlankRichText } from '../../components/richText/richTextValue'

const Field = ({ autoFocus, ...props }) => {
  const ref = useRef(null)
  const [focusOnOpen] = useState(autoFocus)
  // Opened with a tap, so the next thing is typing. A layout effect, because
  // iOS only raises the keyboard within the tap.
  useLayoutEffect(() => {
    if (focusOnOpen) ref.current?.focus()
  }, [focusOnOpen])
  return <RichTextField {...props} ref={ref} entityType='chore_description' />
}

/** A new task's description: one line until it is wanted. */
const DraftDescription = ({ draftId, onChange, onOpen, open, value }) => {
  const { t } = useTranslation('chores')
  const blank = isBlankRichText(value)
  if (open || !blank) {
    return (
      <Field
        autoFocus={blank}
        draftId={draftId}
        value={value}
        onChange={onChange}
      />
    )
  }
  return (
    <Button
      variant='plain'
      color='neutral'
      onClick={onOpen}
      sx={{ fontWeight: 'md', minHeight: 44, mx: -1, px: 1 }}
    >
      {t('choreView.addDescription')}
    </Button>
  )
}

export default DraftDescription
