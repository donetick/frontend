import {
  Check,
  EditNote,
  PlayArrow,
  ThumbDown,
  ThumbUp,
  Unarchive,
} from '@mui/icons-material'
import { Box, Button, ButtonGroup, IconButton, Typography } from '@mui/joy'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { viewportMedia } from '../../../constants/responsive'
import { useThemeSkin } from '../../../contexts/ThemeSkinContext'
import { ChoreStatus } from '../../../utils/Chores'
import { getSafeBottom } from '../../../utils/SafeAreaUtils'

export const ACTION_BAR_CLEARANCE = 136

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
  onReject,
  onRestore,
  onSkip,
  onStart,
  permissions,
}) => {
  const { t } = useTranslation('chores')
  const { skin } = useThemeSkin()
  const completionColor = skin === 'default' ? 'success' : 'primary'

  const barRef = useRef(null)

  // Lets toasts stack above the bar; see NotificationProvider.
  useEffect(() => {
    const node = barRef.current
    const root = document.documentElement
    const observer = new ResizeObserver(() =>
      root.style.setProperty(
        '--bottom-action-bar-height',
        `${node.offsetHeight}px`,
      ),
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--bottom-action-bar-height')
    }
  }, [])

  let message = null
  let actions = null

  if (chore.isActive === false) {
    if (permissions.archive) {
      actions = (
        <Button
          size='lg'
          onClick={onRestore}
          startDecorator={<Unarchive />}
          sx={{ flex: 1 }}
        >
          {t('choreView.unarchive')}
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
    const timerOpen = chore.status !== ChoreStatus.INACTIVE
    actions = (
      <>
        {!timerOpen && (
          <IconButton
            size='lg'
            variant='outlined'
            color='neutral'
            aria-label={t('choreView.startTimer')}
            title={t('choreView.startTimer')}
            onClick={onStart}
          >
            <PlayArrow />
          </IconButton>
        )}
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
        <ButtonGroup
          size='lg'
          variant='solid'
          color={completionColor}
          // Takes nearly all the spare room, and drops to a row of its own when
          // a longer translation leaves none.
          sx={{ flex: '99 0 auto', maxWidth: '100%' }}
        >
          <Button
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
      </>
    )
  }

  return (
    <Box
      component='footer'
      ref={barRef}
      sx={{
        bgcolor: 'background.body',
        borderTop: '1px solid',
        borderColor: 'divider',
        bottom: 0,
        mt: 'auto',
        position: 'sticky',
        py: 1.5,
        zIndex: 'var(--joy-zIndex-badge)',
        // Phones get a thumb-reach bar at the screen edge even when the task
        // is too short to fill the page.
        [viewportMedia.mobile]: {
          insetInline: 0,
          pb: getSafeBottom(12),
          position: 'fixed',
          px: 2,
        },
      }}
    >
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
    </Box>
  )
}

export default TaskActionBar
