import { DnsOutlined } from '@mui/icons-material'
import { Box, Button, Link, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import Logo from '../../Logo'
import { useResource } from '../../queries/ResourceQueries'
import { isOfficialDonetickInstance } from '../../utils/FeatureToggle'
import { haptic, isNativeApp, markOnboardingSeen } from '../../utils/Onboarding'
import { AuthDivider, LegalLinks } from '../Authorization/AuthFields'
import { authButtonSx } from '../Authorization/authStyles'
import SocialAuthButtons, {
  hasSocialProviders,
} from '../Authorization/SocialAuthButtons'
import { enter } from './OnboardingParts'
import { clearTravel, useScreenNavigate } from './screenMotion'
import { swipeSx, useScreenSwipe } from './useScreenSwipe'

/**
 * The fork at the end of onboarding: create an account or sign in. Kept
 * deliberately thin — one decision, no form — so the actual auth screens stay
 * the only place credentials are handled.
 */
const GetStartedView = () => {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const moveTo = useScreenNavigate()
  const swipe = useScreenSwipe({
    onBack: () =>
      moveTo('/onboarding', {
        back: true,
        replace: true,
        state: { atLastSlide: true },
      }),
  })
  const { data: resource } = useResource()
  const signupDisabled = Boolean(resource?.is_user_creation_disabled)

  const [isOfficial, setIsOfficial] = useState(false)

  useEffect(() => {
    // Reaching this screen means onboarding is done, even if the user came
    // here from a deep link rather than the carousel, and even if they leave
    // through a social sign-in rather than one of the buttons below.
    markOnboardingSeen()
    track('onboarding_step_viewed', { step: 'get_started' })

    let cancelled = false
    isOfficialDonetickInstance().then(result => {
      if (!cancelled) setIsOfficial(result)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Google and Apple only exist on donetick.com: a self-hosted server picked
  // from "Connect to a self-hosted server" has its own sign-in screen.
  const showSocial = isOfficial && hasSocialProviders() && !signupDisabled

  const go = path => {
    haptic()
    clearTravel()
    navigate(path)
  }

  return (
    <Box
      component='main'
      {...swipe}
      sx={{
        ...swipeSx,
        minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        px: 3,
        pb: 3,
        bgcolor: 'background.body',
        // The parts slide in from beyond the edge.
        overflowX: 'clip',
      }}
    >
      <Box
        data-screen-part='content'
        sx={{
          width: '100%',
          maxWidth: 420,
          my: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 1.5,
            mb: 4,
            ...enter(0),
          }}
        >
          <Box
            sx={{
              position: 'relative',
              display: 'grid',
              placeItems: 'center',
              // Same primary wash the onboarding vignettes sit on.
              '&::before': {
                content: '""',
                position: 'absolute',
                width: 190,
                height: 190,
                borderRadius: '50%',
                bgcolor: 'primary.softBg',
                opacity: 0.6,
                filter: 'blur(30px)',
              },
              '& > *': { position: 'relative' },
            }}
          >
            <Logo size='96px' />
          </Box>
          <Typography
            level='h1'
            sx={{
              fontSize: '2rem',
              fontWeight: 700,
              letterSpacing: '-0.02em',
              textWrap: 'balance',
            }}
          >
            Done
            <Box component='span' sx={{ color: 'primary.500' }}>
              tick
            </Box>
          </Typography>
          <Typography
            level='body-md'
            sx={{
              color: 'text.secondary',
              maxWidth: '30ch',
              textWrap: 'pretty',
            }}
          >
            {signupDisabled
              ? t('onboarding.getStarted.subtitleSignupDisabled')
              : t('onboarding.getStarted.subtitleSignupEnabled')}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            ...enter(90),
          }}
        >
          {showSocial && (
            <>
              {/* Google and Apple both sign in and sign up: the account is
                  created on first use, so this is the shortest way in. */}
              <SocialAuthButtons variant='continue' includeOidc={false} />
              <AuthDivider />
            </>
          )}
          {!signupDisabled && (
            <Button
              size='lg'
              fullWidth
              variant={showSocial ? 'soft' : 'solid'}
              onClick={() => go('/signup')}
              sx={authButtonSx}
            >
              {showSocial
                ? t('onboarding.getStarted.signUpWithEmail')
                : t('onboarding.getStarted.createAccount')}
            </Button>
          )}
          <Button
            size='lg'
            fullWidth
            variant={
              signupDisabled ? 'solid' : showSocial ? 'plain' : 'outlined'
            }
            color={signupDisabled ? 'primary' : 'neutral'}
            onClick={() => go('/login')}
            sx={authButtonSx}
          >
            {signupDisabled
              ? t('onboarding.getStarted.signIn')
              : t('onboarding.getStarted.alreadyHaveAccount')}
          </Button>
        </Box>

        {isNativeApp() && (
          <Box sx={{ mt: 2.5, textAlign: 'center', ...enter(160) }}>
            <Link
              component='button'
              type='button'
              level='body-sm'
              color='neutral'
              underline='hover'
              startDecorator={<DnsOutlined fontSize='small' />}
              onClick={() => go('/login/settings')}
            >
              {t('onboarding.getStarted.connectSelfHosted')}
            </Link>
          </Box>
        )}
      </Box>

      <Box sx={{ width: '100%', maxWidth: 420, ...enter(220) }}>
        <LegalLinks />
      </Box>
    </Box>
  )
}

export default GetStartedView
