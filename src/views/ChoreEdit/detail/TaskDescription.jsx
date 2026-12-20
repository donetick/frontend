import { Box, Button } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDescriptionHtml } from '../../../hooks/useDescriptionHtml'
import {
  richTextFrameSx,
  richTextSx,
} from '../../components/richText/richTextSx'
import {
  decodeHtmlEntities,
  hasHtmlTags,
} from '../../components/richText/richTextValue'

const COLLAPSED_HEIGHT = 240
// Collapsing to hide a line or two costs a tap and saves nothing.
const COLLAPSE_SLACK = 72

const TaskDescription = ({ choreId, onEdit, value }) => {
  const { t } = useTranslation('chores')
  const contentRef = useRef(null)
  const [overflows, setOverflows] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const html = useDescriptionHtml(value, { choreId })

  // Embedded images load late and the task pane can be resized, so measure on
  // every size change rather than once.
  useEffect(() => {
    const node = contentRef.current
    if (!node) return undefined
    const observer = new ResizeObserver(() =>
      setOverflows(node.scrollHeight > COLLAPSED_HEIGHT + COLLAPSE_SLACK),
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const collapsed = overflows && !expanded

  const handleClick = event => {
    // Following a link or selecting text to copy isn't a request to edit.
    if (event.target.closest('a')) return
    if (!window.getSelection().isCollapsed) return
    onEdit({
      caretPoint: { x: event.clientX, y: event.clientY },
      displayHtml: html,
    })
  }

  return (
    <Box sx={{ position: 'relative' }}>
      {/* The text can hold links, so it can't be a button itself. This is the
          same action for keyboards and screen readers. */}
      {onEdit && (
        <Button
          data-edit-description
          size='sm'
          variant='soft'
          onClick={() => onEdit({ displayHtml: html })}
          sx={{
            position: 'absolute',
            right: 0,
            top: 0,
            zIndex: 1,
            '&:not(:focus-visible)': {
              clipPath: 'inset(50%)',
              pointerEvents: 'none',
            },
          }}
        >
          {t('choreView.editDescription')}
        </Button>
      )}
      <Box
        id='task-description'
        onClick={onEdit ? handleClick : undefined}
        sx={{
          ...richTextSx,
          ...richTextFrameSx,
          overflow: 'hidden',
          ...(onEdit && {
            cursor: 'text',
            '@media (hover: hover)': {
              '&:hover': { bgcolor: 'background.level1' },
            },
          }),
          ...(collapsed && {
            maxHeight: COLLAPSED_HEIGHT,
            maskImage: 'linear-gradient(#000 75%, transparent)',
          }),
        }}
      >
        <Box
          ref={contentRef}
          className='ql-editor'
          {...(hasHtmlTags(value)
            ? {
                dangerouslySetInnerHTML: { __html: html },
                // Only the editor needs to preserve runs of spaces.
                style: { whiteSpace: 'normal' },
              }
            : {
                children: decodeHtmlEntities(value),
                style: { whiteSpace: 'pre-wrap' },
              })}
        />
      </Box>
      {overflows && (
        <Button
          variant='plain'
          size='sm'
          aria-controls='task-description'
          aria-expanded={expanded}
          onClick={() => setExpanded(open => !open)}
          sx={{ minHeight: 44, mt: 1, mx: -1, px: 1 }}
        >
          {t(expanded ? 'choreView.showLess' : 'activity.showMore')}
        </Button>
      )}
    </Box>
  )
}

export default TaskDescription
