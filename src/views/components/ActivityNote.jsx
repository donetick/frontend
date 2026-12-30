import {
  KeyboardArrowDownRounded,
  KeyboardArrowUpRounded,
} from '@mui/icons-material'
import { Box, Button } from '@mui/joy'
import DOMPurify from 'dompurify'
import PropTypes from 'prop-types'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { hasHtmlTags, isBlankRichText } from './richText/richTextValue'
import RichTextView from './richText/RichTextView'

const PREVIEW_LINES = 3
const LINE_HEIGHT = 1.5
const PREVIEW_HEIGHT = `${PREVIEW_LINES * LINE_HEIGHT}em`

// Notes from other members render automatically. Keep Quill formatting and
// the path used to restore offline images, without arbitrary styles or forms.
const NOTE_MARKUP = {
  ALLOWED_TAGS:
    'p br strong b i em s u a img ul ol li span blockquote pre code h1 h2 h3 h4 div sub sup'.split(
      ' ',
    ),
  ALLOWED_ATTR: 'alt class dir dt-data-path href rel src target'.split(' '),
}

const ActivityNote = ({ sx, value }) => {
  const { t } = useTranslation('chores')
  const id = useId()
  const contentRef = useRef(null)
  const [overflows, setOverflows] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const note = useMemo(() => {
    const text = hasHtmlTags(value)
      ? DOMPurify.sanitize(value, NOTE_MARKUP)
      : value
    return isBlankRichText(text) ? null : text
  }, [value])

  useEffect(() => {
    const node = contentRef.current
    if (!node) return
    // Measure the full note even when clipped. Photos and pane resizes can
    // change how much fits after the initial render.
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const lineHeight = parseFloat(getComputedStyle(node).lineHeight)
      const limit = PREVIEW_LINES * lineHeight + 1
      // A photo can fit as a thumbnail while still having more to show.
      setOverflows(
        contentRect.height > limit ||
          Array.from(node.querySelectorAll('img')).some(
            img => img.naturalHeight > limit,
          ),
      )
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [note])

  if (!note) return null

  const maxHeight = expanded ? undefined : PREVIEW_HEIGHT

  return (
    <Box
      sx={{
        bgcolor: 'background.level1',
        borderRadius: 'sm',
        mt: 0.5,
        px: 1.5,
        pt: 1,
        pb: overflows ? 0 : 1,
        ...sx,
      }}
    >
      <Box
        id={id}
        onFocus={event => {
          // Reveal links reached by tabbing past the preview.
          if (
            event.target.getBoundingClientRect().bottom >
            event.currentTarget.getBoundingClientRect().bottom
          ) {
            setExpanded(true)
          }
        }}
        sx={{
          fontSize: 'sm',
          lineHeight: LINE_HEIGHT,
          maxHeight,
          overflow: 'clip',
          '&& .ql-editor.ql-editor': {
            fontSize: 'inherit',
            lineHeight: 'inherit',
            '& p, & ol, & ul': { my: 0 },
            '& img': {
              maxHeight,
              verticalAlign: 'top',
            },
          },
        }}
      >
        <Box ref={contentRef} dir='auto'>
          <RichTextView value={note} />
        </Box>
      </Box>
      {overflows && (
        <Button
          aria-controls={id}
          aria-expanded={expanded}
          size='sm'
          variant='plain'
          color='neutral'
          endDecorator={
            expanded ? <KeyboardArrowUpRounded /> : <KeyboardArrowDownRounded />
          }
          onClick={() => setExpanded(open => !open)}
          sx={{ minHeight: 44, mx: -1, px: 1 }}
        >
          {t(expanded ? 'choreView.showLess' : 'activity.showMore')}
        </Button>
      )}
    </Box>
  )
}

ActivityNote.propTypes = {
  sx: PropTypes.object,
  value: PropTypes.string.isRequired,
}

export default ActivityNote
