import { IosShareRounded } from '@mui/icons-material'
import {
  Box,
  Button,
  FormControl,
  FormLabel,
  Input,
  Typography,
} from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import Logo from '../../Logo'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { copyText } from '../../utils/Clipboard'
import { GetUserCircle } from '../../utils/Fetcher'
import { buildInviteLink, shareInviteLink } from '../../utils/InviteLink'
import { findOwnCircle } from '../../utils/JoinRequest'
import { haptic } from '../../utils/Onboarding'
import { authButtonSx, authInputSx } from '../Authorization/authStyles'
import { enter, OnboardingHeading, OnboardingShell } from './OnboardingParts'
import { cardSx, Stage } from './OnboardingVignettes'

/** The invite as it lands in their messages, updating as the name is typed. */
const InviteMessage = ({ sender, text }) => {
  const { t } = useTranslation()
  return (
    <Stage isLive sx={{ mb: 4, ...enter(0) }}>
      <Typography
        level='body-sm'
        sx={{ textAlign: 'center', fontWeight: 600, color: 'text.secondary' }}
      >
        {t('circleSetup.previewLabel')}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
        <Box
          aria-hidden='true'
          sx={{
            flex: '0 0 auto',
            width: 34,
            height: 34,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'primary.softBg',
            color: 'text.primary',
            fontWeight: 700,
          }}
        >
          {Array.from(sender ?? '')[0]?.toUpperCase()}
        </Box>
        <Box
          sx={{
            ...cardSx,
            flex: 1,
            minWidth: 0,
            borderEndStartRadius: '6px',
            overflow: 'hidden',
          }}
        >
          <Typography
            level='body-sm'
            textColor='text.primary'
            sx={{ px: 1.75, py: 1.25, overflowWrap: 'anywhere' }}
          >
            {text}
          </Typography>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              px: 1.75,
              py: 1.25,
              bgcolor: 'background.level1',
            }}
          >
            <Logo size='30px' />
            <Box sx={{ minWidth: 0 }}>
              <Typography
                level='title-sm'
                sx={{ fontWeight: 600, lineHeight: 1.3 }}
              >
                {t('circleSetup.shareTitle')}
              </Typography>
              <Typography level='body-xs' textColor='text.secondary'>
                {t('circleSetup.previewLink')}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>
    </Stage>
  )
}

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
  // Only ever goes into the message: not saved, not tracked.
  const [name, setName] = useState('')

  const circle = findOwnCircle(circles, userProfile)
  const inviteCode = circle?.invite_code

  const inviteText = () => {
    if (name.trim()) return t('circleSetup.shareTextTo', { name: name.trim() })
    return circle?.name
      ? t('circleSetup.shareTextNamed', { name: circle.name })
      : t('circleSetup.shareText')
  }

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
        text: inviteText(),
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
    <OnboardingShell progress={80}>
      <InviteMessage
        sender={userProfile?.displayName || userProfile?.username}
        text={inviteText()}
      />
      <OnboardingHeading
        mb={3}
        title={t('circleSetup.inviteTitle')}
        subtitle={t('circleSetup.inviteSubtitle')}
      />

      <Box sx={{ ...enter(120) }}>
        <FormControl>
          <FormLabel>{t('circleSetup.nameLabel')}</FormLabel>
          <Input
            value={name}
            autoComplete='off'
            onChange={event => setName(event.target.value)}
            slotProps={{ input: { enterKeyHint: 'done', maxLength: 40 } }}
            sx={authInputSx}
          />
        </FormControl>

        {loadFailed && (
          <Typography
            level='body-sm'
            role='status'
            sx={{ mt: 1.5, color: 'text.secondary' }}
          >
            {t('circleSetup.codeUnavailable')}
          </Typography>
        )}

        <Button
          size='lg'
          fullWidth
          loading={isSharing}
          disabled={!inviteCode}
          onClick={shareInvite}
          startDecorator={<IosShareRounded />}
          sx={{ ...authButtonSx, mt: 3 }}
        >
          {t('circleSetup.shareInvite')}
        </Button>
        <Button
          size='lg'
          variant='plain'
          fullWidth
          disabled={!inviteCode}
          onClick={copyCode}
          sx={{ ...authButtonSx, mt: 0.5 }}
        >
          {t('circleSetup.copyCodeInstead')}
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
