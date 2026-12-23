import {
  Check,
  EditNote,
  Pause,
  PlayArrow,
  Repeat,
  ThumbDown,
  ThumbUp,
  Unarchive,
} from '@mui/icons-material'
import { Box, Button, ButtonGroup, IconButton, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import KeyboardShortcutHint from '../../../components/common/KeyboardShortcutHint'
import { usePageShortcutScope } from '../../../contexts/KeyboardShortcutScopeContext'
import { useThemeSkin } from '../../../contexts/ThemeSkinContext'
import { usePageShortcuts } from '../../../hooks/usePageShortcuts'
import { useShortcutTips } from '../../../hooks/useShortcutTips'
import { ChoreStatus } from '../../../utils/Chores'
import { hasEnded } from '../../../utils/RepeatBounds'
import ActionBar from './ActionBar'

/**
 * Pinned to the bottom so settling the task never needs a scroll. Shows only
 * what this person can do right now; when that is nothing, it says why instead
 * of showing dead buttons.
 */
const TaskActionBar = ({
  availableFrom,
  canSkip,
  chore,
  isCompleting,
  onApprove,
  onComplete,
  onCompleteWithDetails,
  onPause,
  onReject,
  onRestore,
  onSkip,
  onStart,
  permissions,
}) => {
  const { t } = useTranslation(['chores', 'timer'])
  const { skin } = useThemeSkin()
  const completionColor = skin === 'default' ? 'success' : 'primary'

  const canComplete =
    chore.isActive !== false &&
    chore.status !== ChoreStatus.PENDING_APPROVAL &&
    permissions.complete &&
    !availableFrom
  const showHints = usePageShortcuts((event, withCommand) => {
    if (!withCommand || event.altKey || event.shiftKey) return
    if (event.key !== 'Enter' || !canComplete || isCompleting) return
    event.preventDefault()
    onComplete()
  })

  useShortcutTips(
    () => [
      canComplete && { label: t('choreView.markAsDone'), shortcut: 'Enter' },
    ],
    usePageShortcutScope(),
  )

  let message = null
  let actions = null

  if (chore.isActive === false) {
    if (permissions.archive) {
      actions = (
        <Button
          size='lg'
          onClick={onRestore}
          startDecorator={hasEnded(chore) ? <Repeat /> : <Unarchive />}
          sx={{ flex: 1 }}
        >
          {t(
            hasEnded(chore)
              ? 'taskPage.bounds.keepRepeating'
              : 'choreView.unarchive',
          )}
        </Button>
      )
    } else {
      message = t('permissions.archive')
    }
  } else if (chore.status === ChoreStatus.PENDING_APPROVAL) {
    if (permissions.approve) {
      actions = (
        <>
          <Button
            size='lg'
            variant='outlined'
            color='danger'
            onClick={onReject}
            startDecorator={<ThumbDown />}
            sx={{ flex: 1 }}
          >
            {t('choreView.reject')}
          </Button>
          <Button
            size='lg'
            color={completionColor}
            onClick={onApprove}
            startDecorator={<ThumbUp />}
            sx={{ flex: 2 }}
          >
            {t('choreView.approve')}
          </Button>
        </>
      )
    } else {
      message = t('permissions.approval')
    }
  } else if (!permissions.complete) {
    message = t('permissions.complete')
  } else if (availableFrom) {
    message = t('choreView.availableToCompleteStarting', {
      date: availableFrom,
    })
  } else {
    const isRunning = chore.status === ChoreStatus.ACTIVE
    const timerLabel = isRunning
      ? t('timer:pause')
      : chore.status === ChoreStatus.PAUSED
        ? t('timer:resume')
        : t('choreView.startTimer')
    actions = (
      <>
        <IconButton
          size='lg'
          variant='outlined'
          color='neutral'
          aria-label={timerLabel}
          title={timerLabel}
          onClick={isRunning ? onPause : onStart}
        >
          {isRunning ? <Pause /> : <PlayArrow />}
        </IconButton>
        {canSkip && (
          <Button
            size='lg'
            variant='outlined'
            color='neutral'
            onClick={onSkip}
            sx={{ flex: '1 0 auto', px: 2 }}
          >
            {t('choreView.skip')}
          </Button>
        )}
        <Box
          // Takes nearly all the spare room, and drops to a row of its own when
          // a longer translation leaves none.
          sx={{
            display: 'flex',
            flex: '99 0 auto',
            maxWidth: '100%',
            position: 'relative',
          }}
        >
          <ButtonGroup
            size='lg'
            variant='solid'
            color={completionColor}
            sx={{ flex: 1 }}
          >
            <Button
              aria-keyshortcuts='Meta+Enter Control+Enter'
              loading={isCompleting}
              loadingPosition='start'
              onClick={onComplete}
              startDecorator={<Check />}
              sx={{ flex: 1, minWidth: 0, px: 1.5 }}
            >
              {t('choreView.markAsDone')}
            </Button>
            <IconButton
              disabled={isCompleting}
              aria-label={t('choreView.completeWithDetails')}
              title={t('choreView.completeWithDetails')}
              onClick={onCompleteWithDetails}
            >
              <EditNote />
            </IconButton>
          </ButtonGroup>
          {/* The leading corner: the trailing one belongs to the details button. */}
          <KeyboardShortcutHint
            corner
            show={showHints}
            shortcut='Enter'
            sx={{ insetInlineEnd: 'auto', insetInlineStart: -6 }}
          />
        </Box>
      </>
    )
  }

  return (
    <ActionBar>
      {message && (
        <Typography
          level='body-sm'
          sx={{ color: 'text.secondary', textAlign: 'center' }}
        >
          {message}
        </Typography>
      )}
      {actions && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>{actions}</Box>
      )}
    </ActionBar>
  )
}

export default TaskActionBar
