import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'

// Inline **bold**, *italic* and `code` only, rendered as elements (never as
// HTML), so assistant text cannot inject markup.
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g

const renderInline = text =>
  text.split(INLINE).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <Box
          component='code'
          key={index}
          sx={{
            bgcolor: 'background.level1',
            borderRadius: 'xs',
            fontFamily: 'code',
            fontSize: '0.875em',
            px: 0.5,
          }}
        >
          {part.slice(1, -1)}
        </Box>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    return part
  })

const BULLET = /^\s*([-*•]|\d+[.)])\s+(.*)$/
const HEADING = /^#{1,6}\s+(.*)$/

/** Small markdown subset: paragraphs, headings, bullet/numbered lists. */
const AssistantMarkdown = ({ text }) => {
  const blocks = []
  let list = null
  const flush = () => {
    if (list) blocks.push(list)
    list = null
  }
  for (const line of String(text ?? '').split('\n')) {
    const bullet = line.match(BULLET)
    const heading = line.match(HEADING)
    if (bullet) {
      const ordered = /\d/.test(bullet[1])
      if (list && list.ordered !== ordered) flush()
      list ??= { type: 'list', ordered, items: [] }
      list.items.push(bullet[2])
    } else if (heading) {
      flush()
      blocks.push({ type: 'heading', text: heading[1] })
    } else if (!line.trim()) {
      flush()
    } else {
      flush()
      blocks.push({ type: 'p', text: line })
    }
  }
  flush()

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {blocks.map((block, index) =>
        block.type === 'list' ? (
          <Box
            component={block.ordered ? 'ol' : 'ul'}
            key={index}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 0.5,
              listStyleType: block.ordered ? 'decimal' : 'disc',
              m: 0,
              pl: 2.75,
              '& li::marker': { color: 'text.tertiary' },
            }}
          >
            {block.items.map((item, i) => (
              <Typography
                component='li'
                level='body-md'
                key={i}
                sx={{ display: 'list-item', overflowWrap: 'anywhere' }}
              >
                {renderInline(item)}
              </Typography>
            ))}
          </Box>
        ) : (
          <Typography
            key={index}
            level={block.type === 'heading' ? 'title-md' : 'body-md'}
            sx={{
              overflowWrap: 'anywhere',
              textWrap: 'pretty',
              ...(block.type === 'heading' && index > 0 ? { mt: 0.75 } : {}),
            }}
          >
            {renderInline(block.text)}
          </Typography>
        ),
      )}
    </Box>
  )
}

AssistantMarkdown.propTypes = { text: PropTypes.string }

export default AssistantMarkdown
