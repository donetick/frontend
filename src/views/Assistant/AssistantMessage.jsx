import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { forwardRef } from 'react'

import AssistantMarkdown from './AssistantMarkdown'
import AssistantProposal from './AssistantProposal'
import { enterSx } from './assistantUi'

/** One turn: the user's words in a bubble, or a reply with its changes. */
const AssistantMessage = forwardRef(
  ({ collapsible, disabled: busy, message, onApply, onUndo }, ref) => {
    const { actions, id, role, text } = message
    if (role === 'user') {
      return (
        <Box
          data-message-id={id}
          sx={{
            ...enterSx,
            alignSelf: 'flex-end',
            bgcolor: 'background.level1',
            borderRadius: '18px',
            borderBottomRightRadius: '6px',
            maxWidth: '85%',
            px: 1.75,
            py: 1,
          }}
        >
          <Typography
            level='body-md'
            textColor='text.primary'
            sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
          >
            {text}
          </Typography>
        </Box>
      )
    }
    if (!text && !actions?.length) return null
    return (
      <Box
        data-message-id={id}
        sx={{
          ...enterSx,
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          minWidth: 0,
        }}
      >
        {text && <AssistantMarkdown text={text} />}
        {actions?.length > 0 && (
          <AssistantProposal
            ref={ref}
            message={message}
            disabled={busy}
            collapsible={collapsible}
            onApply={onApply}
            onUndo={onUndo}
          />
        )}
      </Box>
    )
  },
)

AssistantMessage.displayName = 'AssistantMessage'

AssistantMessage.propTypes = {
  collapsible: PropTypes.bool,
  disabled: PropTypes.bool.isRequired,
  message: PropTypes.shape({
    actions: PropTypes.array,
    id: PropTypes.string.isRequired,
    role: PropTypes.string.isRequired,
    text: PropTypes.string,
  }).isRequired,
  onApply: PropTypes.func.isRequired,
  onUndo: PropTypes.func.isRequired,
}

export default AssistantMessage
