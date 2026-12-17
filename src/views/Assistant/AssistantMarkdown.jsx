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
        <Box component='code' key={index} sx={{ fontFamily: 'monospace' }}>
          {part.slice(1, -1)}
        </Box>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    return part
  })

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/
const HEADING = /^#{1,6}\s+(.*)$/

/** Small markdown subset: paragraphs, headings, bullet/numbered lists. */
const AssistantMarkdown = ({ text }) => {
  const blocks = []
  let list = null
  const flush = () => {
    if (list) blocks.push({ type: 'list', items: list })
    list = null
  }
  for (const line of String(text ?? '').split('\n')) {
    const bullet = line.match(BULLET)
    const heading = line.match(HEADING)
    if (bullet) {
      list = [...(list ?? []), bullet[1]]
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
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      {blocks.map((block, index) =>
        block.type === 'list' ? (
          <Box
            component='ul'
            key={index}
            sx={{ m: 0, pl: 2.5, '& li': { mb: 0.25 } }}
          >
            {block.items.map((item, i) => (
              <Typography component='li' level='body-md' key={i}>
                {renderInline(item)}
              </Typography>
            ))}
          </Box>
        ) : (
          <Typography
            key={index}
            level={block.type === 'heading' ? 'title-sm' : 'body-md'}
            sx={{ overflowWrap: 'anywhere' }}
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
