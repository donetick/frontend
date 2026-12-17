import {
  CheckCircleRounded,
  ErrorOutlineRounded,
  ExpandMore,
  Undo,
  WarningAmberRounded,
} from '@mui/icons-material'
import {
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Sheet,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { forwardRef, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  isPendingAction,
  pendingDependents,
  pendingPrerequisites,
  withDependencies,
} from './assistantActions'

const rowSx = {
  alignItems: 'flex-start',
  display: 'flex',
  gap: 1.25,
  minHeight: 44,
  position: 'relative',
  px: 1.5,
  py: 1,
  '& + &': { borderTop: '1px solid', borderColor: 'divider' },
}

const iconSlotSx = {
  alignItems: 'center',
  display: 'flex',
  flexShrink: 0,
  height: 22,
  justifyContent: 'center',
  width: 20,
}

/**
 * The changes one reply proposed, shown right under it. Pending changes are a
 * checklist (all checked by default) settled with one button; applied ones
 * keep their Undo in the same place.
 */
const AssistantProposal = forwardRef(
  ({ collapsible, disabled, message, onApply, onUndo }, ref) => {
    const { t } = useTranslation('common')
    const listId = useId()
    // Remember what the user unchecked, not what is checked: a change that
    // fails and comes back as pending is then selected again by default.
    const [unchecked, setUnchecked] = useState(() => new Set())
    const [expanded, setExpanded] = useState(false)

    const actions = message.actions ?? []
    const pending = actions.filter(isPendingAction)
    const settled = actions.filter(action => !isPendingAction(action))
    const byId = new Map(actions.map(action => [action.id, action]))
    const applying = pending.some(action => action.busy)
    const eligible = new Set(
      pending
        .filter(action => withDependencies(actions, [action.id]).length > 0)
        .map(action => action.id),
    )
    const selected = pending.filter(
      action => eligible.has(action.id) && !unchecked.has(action.id),
    )

    const toggle = (id, checked) =>
      setUnchecked(prev => {
        const next = new Set(prev)
        if (checked) {
          // Checking a change also checks what it needs.
          next.delete(id)
          pendingPrerequisites(actions, id).forEach(dep => next.delete(dep))
        } else {
          // Unchecking one also unchecks what cannot happen without it.
          next.add(id)
          pendingDependents(actions, id).forEach(dep => next.add(dep))
        }
        return next
      })

    const apply = () =>
      onApply(
        message,
        selected.map(action => action.id),
        pending
          .filter(action => !selected.includes(action))
          .map(action => action.id),
      )
    const skipAll = () =>
      onApply(
        message,
        [],
        pending.map(action => action.id),
      )

    const appliedCount = settled.filter(a => a.status === 'applied').length
    const skippedCount = settled.length - appliedCount
    const settledSummary = [
      appliedCount > 0 &&
        t('assistant.actions.appliedCount', { count: appliedCount }),
      skippedCount > 0 &&
        t('assistant.actions.skippedCount', { count: skippedCount }),
    ]
      .filter(Boolean)
      .join(' · ')
    // An older, fully settled proposal folds to one line.
    const folded = collapsible && !pending.length && !expanded

    const renderPending = action => {
      const canApply = eligible.has(action.id)
      const missing = (action.dependsOn ?? [])
        .map(id => byId.get(id))
        .filter(dep => dep && dep.status !== 'applied')
      return (
        <Box key={action.id} component='li' sx={rowSx}>
          <Box sx={iconSlotSx}>
            {action.busy ? (
              <CircularProgress
                size='sm'
                sx={{ '--CircularProgress-size': '18px' }}
              />
            ) : (
              <Checkbox
                size='sm'
                overlay
                checked={canApply && !unchecked.has(action.id)}
                disabled={disabled || !canApply}
                onChange={event => toggle(action.id, event.target.checked)}
                slotProps={{
                  input: { 'aria-describedby': `${listId}-${action.id}` },
                }}
                aria-label={action.summary}
              />
            )}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              level='body-sm'
              textColor={canApply ? 'text.primary' : 'text.tertiary'}
              sx={{ overflowWrap: 'anywhere' }}
            >
              {action.summary}
            </Typography>
            <Box id={`${listId}-${action.id}`}>
              {action.status === 'failed' && (
                <Typography
                  level='body-xs'
                  color='danger'
                  startDecorator={<ErrorOutlineRounded />}
                >
                  {t('assistant.actions.failed', {
                    error: action.error || t('assistant.errors.generic'),
                  })}
                </Typography>
              )}
              {!canApply ? (
                <Typography level='body-xs' textColor='text.tertiary'>
                  {t('assistant.actions.blocked')}
                </Typography>
              ) : (
                missing.length > 0 && (
                  <Typography level='body-xs' textColor='text.tertiary'>
                    {t('assistant.actions.requires', {
                      summary: missing.map(dep => dep.summary).join(', '),
                    })}
                  </Typography>
                )
              )}
            </Box>
          </Box>
          {action.risk === 'high' && (
            <Chip
              size='sm'
              variant='soft'
              color='warning'
              startDecorator={<WarningAmberRounded />}
              sx={{
                color: 'text.primary',
                flexShrink: 0,
                mt: 0.125,
                // The theme's amber is too light for text; it marks the icon.
                '& svg': { color: 'warning.500' },
              }}
            >
              {t('assistant.actions.highRisk')}
            </Chip>
          )}
        </Box>
      )
    }

    const renderSettled = action => {
      const applied = action.status === 'applied'
      return (
        <Box key={action.id} component='li' sx={rowSx}>
          <Box sx={iconSlotSx}>
            {applied ? (
              <CheckCircleRounded
                color='success'
                sx={{ fontSize: 18 }}
                aria-hidden='true'
              />
            ) : (
              <Box
                aria-hidden='true'
                sx={{
                  bgcolor: 'neutral.outlinedBorder',
                  borderRadius: 1,
                  height: 2,
                  width: 10,
                }}
              />
            )}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              level='body-sm'
              textColor={applied ? 'text.primary' : 'text.tertiary'}
              sx={{
                overflowWrap: 'anywhere',
              }}
            >
              {action.summary}
            </Typography>
            <Typography level='body-xs' textColor='text.tertiary'>
              {applied
                ? t('assistant.actions.applied')
                : action.status === 'undone'
                  ? t('assistant.actions.undone')
                  : t('assistant.actions.dismissed')}
            </Typography>
          </Box>
          {applied && action.undo?.length > 0 && (
            <Button
              size='sm'
              variant='plain'
              color='neutral'
              loading={action.busy}
              disabled={disabled}
              startDecorator={<Undo />}
              aria-label={`${t('assistant.actions.undo')}: ${action.summary}`}
              onClick={() => onUndo(message.id, action)}
              sx={{ flexShrink: 0, mt: -0.5, mr: -0.75 }}
            >
              {t('assistant.actions.undo')}
            </Button>
          )}
        </Box>
      )
    }

    const listSx = { listStyle: 'none', m: 0, p: 0 }
    const sectionDivider = { borderTop: '1px solid', borderColor: 'divider' }

    return (
      <Sheet
        variant='outlined'
        component='section'
        aria-label={t('assistant.actions.suggested', { count: actions.length })}
        sx={{
          bgcolor: 'background.surface',
          borderRadius: 'lg',
          overflow: 'hidden',
        }}
      >
        {pending.length > 0 && (
          <>
            <Box
              sx={{
                alignItems: 'baseline',
                display: 'flex',
                gap: 1,
                px: 1.5,
                pb: 0.5,
                pt: 1.25,
              }}
            >
              <Typography level='title-sm' sx={{ flex: 1 }}>
                {t('assistant.actions.suggested', { count: pending.length })}
              </Typography>
            </Box>
            <Box component='ul' sx={listSx}>
              {pending.map(renderPending)}
            </Box>
            <Box
              ref={ref}
              sx={{
                ...sectionDivider,
                alignItems: 'center',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 1,
                px: 1.5,
                py: 1,
              }}
            >
              <Typography
                level='body-xs'
                textColor='text.tertiary'
                aria-live='polite'
                sx={{ flex: '1 1 12rem', minWidth: 0 }}
              >
                {applying
                  ? t('assistant.actions.applying')
                  : selected.length < pending.length && selected.length > 0
                    ? t('assistant.actions.skipHint', {
                        count: pending.length - selected.length,
                      })
                    : null}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, ml: 'auto' }}>
                <Button
                  size='sm'
                  variant='plain'
                  color='neutral'
                  disabled={disabled}
                  onClick={skipAll}
                >
                  {t('assistant.actions.skipAll')}
                </Button>
                <Button
                  size='sm'
                  disabled={disabled || !selected.length}
                  loading={applying}
                  onClick={apply}
                >
                  {selected.some(action => action.status === 'failed') &&
                  selected.every(action => action.status === 'failed')
                    ? t('assistant.errors.retry')
                    : t('assistant.actions.applyCount', {
                        count: selected.length,
                      })}
                </Button>
              </Box>
            </Box>
          </>
        )}

        {settled.length > 0 && (
          <Box sx={pending.length ? sectionDivider : undefined}>
            {collapsible && !pending.length ? (
              <Button
                fullWidth
                variant='plain'
                color='neutral'
                aria-expanded={!folded}
                aria-controls={listId}
                onClick={() => setExpanded(!expanded)}
                startDecorator={
                  appliedCount > 0 ? (
                    <CheckCircleRounded color='success' />
                  ) : undefined
                }
                endDecorator={
                  <ExpandMore
                    sx={{
                      transform: folded ? undefined : 'rotate(180deg)',
                      transition: 'transform 180ms cubic-bezier(.2,.8,.2,1)',
                      '@media (prefers-reduced-motion: reduce)': {
                        transition: 'none',
                      },
                    }}
                  />
                }
                sx={{
                  borderRadius: 0,
                  fontWeight: 'md',
                  justifyContent: 'flex-start',
                  minHeight: 44,
                  px: 1.5,
                  '& .MuiButton-endDecorator': { ml: 'auto' },
                }}
              >
                {settledSummary}
              </Button>
            ) : null}
            <Box
              component='ul'
              id={listId}
              hidden={folded}
              sx={{
                ...listSx,
                ...(collapsible && !pending.length ? sectionDivider : {}),
              }}
            >
              {settled.map(renderSettled)}
            </Box>
          </Box>
        )}
      </Sheet>
    )
  },
)

AssistantProposal.displayName = 'AssistantProposal'

AssistantProposal.propTypes = {
  collapsible: PropTypes.bool,
  disabled: PropTypes.bool.isRequired,
  message: PropTypes.shape({
    actions: PropTypes.array,
    id: PropTypes.string.isRequired,
  }).isRequired,
  onApply: PropTypes.func.isRequired,
  onUndo: PropTypes.func.isRequired,
}

export default AssistantProposal
