import { Box, Button } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDescriptionHtml } from '../../../hooks/useDescriptionHtml'

const COLLAPSED_HEIGHT = 240
// Collapsing to hide a line or two costs a tap and saves nothing.
const COLLAPSE_SLACK = 72

const decodeHtmlEntities = value =>
  value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')

const hasHtmlTags = value => /<\/?[a-z][\s\S]*>/i.test(value)

const TaskDescription = ({ choreId, value }) => {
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

  return (
    <Box>
      <Box
        id='task-description'
        sx={{
          overflow: 'hidden',
          ...(collapsed && {
            maxHeight: COLLAPSED_HEIGHT,
            maskImage: 'linear-gradient(#000 75%, transparent)',
          }),
        }}
      >
        <Box
          ref={contentRef}
          sx={{
            color: 'text.primary',
            fontSize: 'md',
            lineHeight: 1.55,
            maxWidth: '70ch',
            overflowWrap: 'anywhere',
            '& > :first-of-type': { mt: 0 },
            '& > :last-child': { mb: 0 },
            '& p': { my: 1 },
            '& ul, & ol': { my: 1, paddingInlineStart: 3 },
            '& img': { borderRadius: 'sm', height: 'auto', maxWidth: '100%' },
            '& a': { color: 'primary.plainColor' },
          }}
          {...(hasHtmlTags(value)
            ? { dangerouslySetInnerHTML: { __html: html } }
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
          sx={{ minHeight: 44, mx: -1, px: 1 }}
        >
          {t(expanded ? 'choreView.showLess' : 'activity.showMore')}
        </Button>
      )}
    </Box>
  )
}

export default TaskDescription
