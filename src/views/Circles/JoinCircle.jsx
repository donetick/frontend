import { GroupAddRounded } from '@mui/icons-material'
import { Box, Button, CircularProgress, Input, Typography } from '@mui/joy'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import useAcknowledgmentModal from '../../hooks/useAcknowledgmentModal'
import { useCircleLimits } from '../../hooks/useCircleLimits'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { JoinCircle, PreviewCircleInvite } from '../../utils/Fetcher'
import { parseInviteCode, setJoinRequest } from '../../utils/JoinRequest'
import { markOnboardingSeen } from '../../utils/Onboarding'
import { clearPendingInvite, setPendingInvite } from '../../utils/PendingInvite'
import { isFreshAccount } from '../../utils/PostAuth'
import { authButtonSx } from '../Authorization/authStyles'
import AcknowledgmentModal from '../Modals/Inputs/AcknowledgmentModal'
import { QuietLink } from '../Onboarding/OnboardingParts'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const enter = (delay = 0) => ({
  animation: `joinCircleIn 520ms ${EASE} ${delay}ms both`,
  '@keyframes joinCircleIn': {
    from: { opacity: 0, transform: 'translateY(12px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

const JoinCircleView = () => {
  const { t } = useTranslation()
  const limits = useCircleLimits()
  const { data: userProfile, isLoading: isProfileLoading } = useUserProfile()
  // Read the token rather than useAuth(): the provider's copy only updates
  // through its own login(), so signup and the OAuth callback — which save
  // tokens directly — would still look signed out here. The query hooks read
  // storage the same way.
  const isAuthenticated = !!localStorage.getItem('token')
  const { showError } = useNotification()
  const { ackModalConfig, showAcknowledgment } = useAcknowledgmentModal()
  const [isJoining, setIsJoining] = useState(false)

  const [typedCode, setTypedCode] = useState('')

  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const code = searchParams.get('code')
  const fromSetup = location.state?.fromSetup
  const preview = useQuery({
    queryKey: ['circleInvite', code],
    enabled: Boolean(code && isAuthenticated && userProfile),
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const response = await PreviewCircleInvite(code)
      if (response.status === 400) return { invalid: true }
      // Older servers only support submitting a request.
      return response.ok ? response.json() : null
    },
  })

  const submitJoin = useCallback(() => {
    setIsJoining(true)
    JoinCircle(code)
      .then(resp => {
        clearPendingInvite()
        // A brand-new account has nothing to go back to yet: it waits for the
        // admin on the onboarding screen, or starts onboarding if this failed.
        const isNewUser = fromSetup || isFreshAccount(userProfile)
        if (resp.ok && isNewUser) {
          setJoinRequest(code)
          navigate('/circle-waiting', { replace: true, state: { code } })
        } else if (resp.ok) {
          showAcknowledgment(
            t('joinCircle.requestSentBody'),
            t('joinCircle.requestSentTitle'),
            () => navigate('/chores'),
            t('joinCircle.gotIt'),
            'success',
          )
        } else {
          setIsJoining(false)
          if (resp.status === 409) {
            showError(t('joinCircle.alreadyMember'))
          } else {
            showError(t('joinCircle.joinFailed'))
          }
          navigate(isNewUser ? '/heard-about' : '/chores', { replace: true })
        }
      })
      .catch(() => {
        setIsJoining(false)
        clearPendingInvite()
        showError(t('joinCircle.requestError'))
      })
  }, [code, fromSetup, navigate, showAcknowledgment, showError, t, userProfile])

  // Park the code so it survives the round-trip, including OAuth flows that
  // leave the app entirely.
  const goToAuth = destination => {
    setPendingInvite(code)
    // Otherwise the first-launch gate sends them from here to the slides.
    markOnboardingSeen()
    navigate(destination)
  }

  const submitTypedCode = event => {
    event.preventDefault()
    const parsed = parseInviteCode(typedCode)
    if (parsed) setSearchParams({ code: parsed })
  }

  const inviteCodeField = (
    <Input
      value={code || ''}
      readOnly
      size='lg'
      slotProps={{ input: { style: { textAlign: 'center', fontWeight: 600 } } }}
    />
  )

  let title = t('joinCircle.title')
  let subtitle = null
  let body = null

  if (!code && !isAuthenticated) {
    // Reached from "Join a circle" on the first onboarding screen, or from a
    // link that lost its code. Either way the code can be typed here.
    title = t('circleSetup.joinTitle')
    subtitle = t('circleSetup.joinSubtitle')
    body = (
      <Box
        component='form'
        onSubmit={submitTypedCode}
        sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}
      >
        <Input
          placeholder={t('circleSetup.codePlaceholder')}
          value={typedCode}
          onChange={event => setTypedCode(event.target.value)}
          size='lg'
          fullWidth
          slotProps={{
            input: {
              'aria-label': t('circleSetup.codePlaceholder'),
              autoCapitalize: 'none',
              autoComplete: 'off',
              autoCorrect: 'off',
              enterKeyHint: 'go',
              spellCheck: false,
            },
          }}
        />
        <Button
          type='submit'
          fullWidth
          size='lg'
          disabled={!typedCode.trim()}
          sx={authButtonSx}
        >
          {t('circleSetup.continue')}
        </Button>
        {location.state?.fromOnboarding && (
          <Box sx={{ textAlign: 'center' }}>
            <QuietLink onClick={() => navigate(-1)}>
              {t('circleSetup.back')}
            </QuietLink>
          </Box>
        )}
      </Box>
    )
  } else if (!code) {
    title = t('joinCircle.incompleteTitle')
    subtitle = t('joinCircle.incompleteSubtitle')
    body = (
      <Button
        fullWidth
        size='lg'
        sx={authButtonSx}
        onClick={() => navigate('/chores')}
      >
        {t('joinCircle.goToDonetick')}
      </Button>
    )
    // A token that no longer resolves to a profile is as good as signed out —
    // better to offer sign-in than to spin forever.
  } else if (!isAuthenticated || (!isProfileLoading && !userProfile)) {
    subtitle = t('joinCircle.signedOutSubtitle')
    body = (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Button
          fullWidth
          size='lg'
          sx={authButtonSx}
          onClick={() => goToAuth('/login')}
        >
          {t('joinCircle.signIn')}
        </Button>
        <Button
          fullWidth
          size='lg'
          variant='soft'
          color='neutral'
          sx={authButtonSx}
          onClick={() => goToAuth('/signup')}
        >
          {t('joinCircle.createAccount')}
        </Button>
      </Box>
    )
  } else if (isProfileLoading || preview.isLoading || isJoining) {
    if (isJoining) title = t('joinCircle.sendingTitle')
    subtitle = t('joinCircle.sendingSubtitle')
    body = (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
        <CircularProgress />
      </Box>
    )
  } else {
    if (preview.data?.name)
      title = t('joinCircle.destination', { name: preview.data.name })
    subtitle = t('joinCircle.greetingSubtitle', {
      name: userProfile?.displayName || userProfile?.username,
    })
    body = (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography
          level='body-sm'
          sx={{ textAlign: 'center', color: 'text.secondary' }}
        >
          {t('joinCircle.adminReviewNote')}
        </Typography>
        {!preview.data?.name && (
          <>
            <Typography level='body-sm' sx={{ textAlign: 'center' }}>
              {preview.data?.invalid
                ? t('circleSetup.codeNotFound')
                : t('joinCircle.previewUnavailable')}
            </Typography>
            {inviteCodeField}
          </>
        )}
        <Button
          disabled={preview.data?.invalid}
          fullWidth
          size='lg'
          sx={authButtonSx}
          onClick={submitJoin}
        >
          {t('joinCircle.sendRequest')}
        </Button>
        <Button
          fullWidth
          size='lg'
          variant='plain'
          color='neutral'
          sx={authButtonSx}
          onClick={() => {
            clearPendingInvite()
            navigate(
              fromSetup
                ? '/circle-setup'
                : isFreshAccount(userProfile)
                  ? '/heard-about'
                  : '/chores',
              { replace: true },
            )
          }}
        >
          {t('common:cancel')}
        </Button>
      </Box>
    )
  }

  return (
    <Box
      component='main'
      sx={{
        minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        px: 3,
        pb: 'calc(var(--safe-area-inset-bottom, 0px) + 24px)',
        bgcolor: 'background.body',
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: 420,
          my: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box sx={{ mb: 2, ...enter(0) }}>
          <GroupAddRounded
            sx={{
              display: 'block',
              mx: 'auto',
              fontSize: 48,
              color: 'text.secondary',
            }}
          />
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 1.5,
            mb: 4,
            ...enter(60),
          }}
        >
          <Typography
            level='h1'
            sx={{
              fontSize: '2rem',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              textWrap: 'balance',
              overflowWrap: 'anywhere',
            }}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography
              level='body-md'
              sx={{
                color: 'text.secondary',
                maxWidth: '34ch',
                textWrap: 'pretty',
              }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>

        {limits && code && !isJoining && (
          <Typography level='body-sm' sx={{ textAlign: 'center', mb: 2 }}>
            {t('joinCircle.capacity', limits)}
          </Typography>
        )}
        <Box sx={{ ...enter(120) }}>{body}</Box>
      </Box>

      <AcknowledgmentModal config={ackModalConfig} />
    </Box>
  )
}

export default JoinCircleView
