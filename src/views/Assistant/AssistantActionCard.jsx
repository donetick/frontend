import { Check, Undo } from '@mui/icons-material'
import { Box, Button, Chip, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

/**
 * One proposed change. `action.status` is the server's proposed / applied /
 * failed plus the client-only `dismissed` and `undone`; `action.busy` marks a
 * request in flight.
 */
const AssistantActionCard = ({
  action,
  hasDependencies,
  onApply,
  onDismiss,
  onUndo,
}) => {
  const { t } = useTranslation('common')
  const { busy, status } = action
  const settled = status === 'dismissed' || status === 'undone'

  return (
    <Sheet
      variant='outlined'
      sx={{
        borderRadius: 'md',
        display: 'flex',
        flexDirection: 'column',
        gap: 0.75,
        opacity: settled ? 0.6 : 1,
        p: 1.25,
      }}
    >
      <Box sx={{ alignItems: 'flex-start', display: 'flex', gap: 1 }}>
        <Typography
          level='body-sm'
          sx={{
            flex: 1,
            minWidth: 0,
            overflowWrap: 'anywhere',
            textDecoration: settled ? 'line-through' : 'none',
          }}
          textColor='text.primary'
        >
          {action.summary}
        </Typography>
        {action.risk === 'high' && status !== 'applied' && !settled && (
          <Chip size='sm' color='warning' variant='soft'>
            {t('assistant.actions.highRisk')}
          </Chip>
        )}
      </Box>

      {status === 'failed' && (
        <Typography level='body-xs' color='danger'>
          {t('assistant.actions.failed', {
            error: action.error || t('assistant.errors.generic'),
          })}
        </Typography>
      )}

      {(status === 'proposed' || status === 'failed') && (
        <>
          {hasDependencies && (
            <Typography level='body-xs' textColor='text.tertiary'>
              {t('assistant.actions.needsOthers')}
            </Typography>
          )}
          <Box sx={{ display: 'flex', gap: 0.75 }}>
            <Button
              size='sm'
              loading={busy}
              onClick={onApply}
              startDecorator={<Check />}
            >
              {t('assistant.actions.apply')}
            </Button>
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              disabled={busy}
              onClick={onDismiss}
            >
              {t('assistant.actions.dismiss')}
            </Button>
          </Box>
        </>
      )}

      {status === 'applied' && (
        <Box sx={{ alignItems: 'center', display: 'flex', gap: 1 }}>
          <Chip size='sm' color='success' variant='soft'>
            {t('assistant.actions.applied')}
          </Chip>
          {action.undo?.length > 0 && (
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              loading={busy}
              onClick={onUndo}
              startDecorator={<Undo />}
            >
              {t('assistant.actions.undo')}
            </Button>
          )}
        </Box>
      )}

      {settled && (
        <Typography level='body-xs' textColor='text.tertiary'>
          {status === 'undone'
            ? t('assistant.actions.undone')
            : t('assistant.actions.dismissed')}
        </Typography>
      )}
    </Sheet>
  )
}

AssistantActionCard.propTypes = {
  action: PropTypes.object.isRequired,
  hasDependencies: PropTypes.bool,
  onApply: PropTypes.func.isRequired,
  onDismiss: PropTypes.func.isRequired,
  onUndo: PropTypes.func.isRequired,
}

export default AssistantActionCard
