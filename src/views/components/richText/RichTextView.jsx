import { Box } from '@mui/joy'

import { useDescriptionHtml } from '../../../hooks/useDescriptionHtml'
import { richTextSx } from './richTextSx'
import { decodeHtmlEntities, hasHtmlTags } from './richTextValue'

/** Rich text to read, looking just as it did in the editor. */
const RichTextView = ({ value: rawValue }) => {
  const value = rawValue || ''
  const html = useDescriptionHtml(value)
  return (
    <Box sx={richTextSx}>
      <Box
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
  )
}

export default RichTextView
