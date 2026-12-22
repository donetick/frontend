import { ContentCopyRounded, IosShareRounded } from '@mui/icons-material'
import { Box, Button, IconButton, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { copyText } from '../../utils/Clipboard'
import { GetUserCircle } from '../../utils/Fetcher'
import { buildInviteLink, shareInviteLink } from '../../utils/InviteLink'
import { findOwnCircle } from '../../utils/JoinRequest'
import { haptic } from '../../utils/Onboarding'
import { authButtonSx } from '../Authorization/authStyles'
import { enter, OnboardingHeading, OnboardingShell } from './OnboardingParts'
import { CircleVignette } from './OnboardingVignettes'

/**
 * After the starter tasks, for anyone who isn't doing this alone: now there is
 * something to share. An offer, not a gate, so Continue is always there.
 */
const CircleInviteView = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { showNotification } = useNotification()
  const { data: userProfile } = useUserProfile()
  const [circles, setCircles] = useState([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [isSharing, setIsSharing] = useState(false)

  const circle = findOwnCircle(circles, userProfile)
  const inviteCode = circle?.invite_code

  useEffect(() => {
    track('onboarding_step_viewed', { step: 'circle_invite' })
    GetUserCircle()
      .then(resp => resp.json())
      .then(data => setCircles(data.res ?? []))
      .catch(() => setLoadFailed(true))
  }, [])

  const copyCode = async () => {
    if (!(await copyText(inviteCode))) return
    showNotification({ type: 'success', message: t('circleSetup.codeCopied') })
  }

  const shareInvite = async () => {
    setIsSharing(true)
    haptic()
    try {
      const outcome = await shareInviteLink({
        url: buildInviteLink(inviteCode),
        title: t('circleSetup.shareTitle'),
        text: circle.name
          ? t('circleSetup.shareTextNamed', { name: circle.name })
          : t('circleSetup.shareText'),
        dialogTitle: t('circleSetup.shareDialogTitle'),
      })
      if (outcome === 'shared' || outcome === 'copied') {
        track('invite_shared', { source: 'onboarding', method: outcome })
      }
      if (outcome === 'copied') {
        showNotification({
          type: 'success',
          message: t('circleSetup.linkCopied'),
        })
      }
    } finally {
      setIsSharing(false)
    }
  }

  return (
    <OnboardingShell>
      <Box sx={{ mb: 2, ...enter(0) }}>
        <CircleVignette />
      </Box>
      <OnboardingHeading
        title={t('circleSetup.inviteTitle')}
        subtitle={t('circleSetup.inviteSubtitle')}
      />

      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
          ...enter(120),
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            px: 2,
            py: 1.5,
            mb: 1,
            borderRadius: '16px',
            bgcolor: 'background.surface',
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography
            className='select-text'
            sx={
              inviteCode
                ? {
                    fontFamily:
                      'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: '1.125rem',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    overflowWrap: 'anywhere',
                  }
                : { color: 'text.secondary' }
            }
          >
            {inviteCode ??
              (loadFailed
                ? t('circleSetup.codeUnavailable')
                : t('circleSetup.loadingCode'))}
          </Typography>
          <IconButton
            variant='soft'
            color='primary'
            disabled={!inviteCode}
            onClick={copyCode}
            aria-label={t('circleSetup.copyCodeAria')}
          >
            <ContentCopyRounded />
          </IconButton>
        </Box>

        <Button
          size='lg'
          fullWidth
          loading={isSharing}
          disabled={!inviteCode}
          onClick={shareInvite}
          startDecorator={<IosShareRounded />}
          sx={authButtonSx}
        >
          {t('circleSetup.shareInvite')}
        </Button>
        <Button
          size='lg'
          variant='plain'
          color='neutral'
          fullWidth
          onClick={() => navigate('/bridge-intro', { replace: true })}
          sx={authButtonSx}
        >
          {t('circleSetup.continue')}
        </Button>
      </Box>
    </OnboardingShell>
  )
}

export default CircleInviteView
