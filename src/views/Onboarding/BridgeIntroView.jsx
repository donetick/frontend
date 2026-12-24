import {
  FavoriteRounded,
  LaunchRounded,
  LockRounded,
  PhoneIphoneRounded,
  TaskAltRounded,
} from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { BRIDGE_SIGNUP_URL } from '../../constants/bridge'
import { getBridgeOffer } from '../../utils/BridgeOffer'
import { openExternalLink } from '../../utils/ExternalLinks'
import { haptic } from '../../utils/Onboarding'
import { authButtonSx } from '../Authorization/authStyles'
import {
  enter,
  IconHalo,
  OnboardingHeading,
  OnboardingShell,
  QuietLink,
} from './OnboardingParts'
import { BridgeVignette } from './OnboardingVignettes'
import { useScreenNavigate } from './screenMotion'

// Between the invite and the last screen, so the bar never disappears.
const PROGRESS = 90

const BENEFITS = [
  { key: 'easy', icon: <PhoneIphoneRounded /> },
  { key: 'private', icon: <LockRounded /> },
  { key: 'support', icon: <FavoriteRounded /> },
]

const Row = ({ body, marker, title }) => (
  <Box
    component='li'
    sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}
  >
    <Box
      aria-hidden='true'
      sx={{
        flex: '0 0 auto',
        width: 36,
        height: 36,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'primary.softBg',
        color: 'primary.plainColor',
        fontSize: '0.875rem',
        fontWeight: 700,
        '& svg': { fontSize: '1.2rem' },
      }}
    >
      {marker}
    </Box>
    <Box sx={{ minWidth: 0, alignSelf: 'center' }}>
      <Typography level='title-sm' sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      <Typography
        level='body-sm'
        sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}
      >
        {body}
      </Typography>
    </Box>
  </Box>
)

const Rows = ({ children, component }) => (
  <Box
    component={component}
    sx={{
      display: 'flex',
      flexDirection: 'column',
      gap: 1.75,
      listStyle: 'none',
      m: 0,
      mb: 3.5,
      p: 0,
      ...enter(120),
    }}
  >
    {children}
  </Box>
)

/**
 * For the admin of a self-hosted server, right after they invited their people:
 * phone notifications are the one thing their server can't do by itself, and
 * Bridge is also how they can support Donetick. Everyone else passes straight
 * through to the ready screen. An offer, not a gate.
 *
 * Creating the account happens in the browser, so once that has been opened
 * the screen turns into what is left to do back here.
 */
const BridgeIntroView = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const moveTo = useScreenNavigate()
  const [offer, setOffer] = useState(null)
  const [hasOpenedBridge, setHasOpenedBridge] = useState(false)

  useEffect(() => {
    let cancelled = false
    getBridgeOffer().then(result => {
      if (cancelled) return
      if (!result) {
        navigate('/ready', { replace: true })
        return
      }
      setOffer(result)
      track('onboarding_step_viewed', { step: 'bridge' })
    })
    return () => {
      cancelled = true
    }
  }, [navigate])

  const goNext = () => moveTo('/ready', { replace: true })

  const openBridge = () => {
    haptic('medium')
    track('onboarding_option_selected', { step: 'bridge', option: 'set_up' })
    openExternalLink(BRIDGE_SIGNUP_URL)
    setHasOpenedBridge(true)
  }

  const skip = () => {
    track('onboarding_skipped', { step: 'bridge' })
    goNext()
  }

  if (!offer) return <OnboardingShell progress={PROGRESS} />

  if (hasOpenedBridge) {
    const steps = [
      'account',
      ...(offer.needsEnabling ? ['enable'] : []),
      'connect',
    ]
    return (
      <OnboardingShell key='finish' progress={PROGRESS} onSwipeForward={goNext}>
        <IconHalo icon={<TaskAltRounded />} />
        <OnboardingHeading
          title={t('bridgeIntro.finishTitle')}
          subtitle={t('bridgeIntro.finishSubtitle')}
        />
        <Rows component='ol'>
          {steps.map((step, index) => (
            <Row
              key={step}
              marker={index + 1}
              title={t(`bridgeIntro.steps.${step}.title`)}
              body={t(`bridgeIntro.steps.${step}.body`)}
            />
          ))}
        </Rows>
        <Box sx={{ textAlign: 'center', ...enter(180) }}>
          <Button size='lg' fullWidth onClick={goNext} sx={authButtonSx}>
            {t('bridgeIntro.continue')}
          </Button>
          <QuietLink
            onClick={() => openExternalLink(BRIDGE_SIGNUP_URL)}
            sx={{ minHeight: 44, mt: 1 }}
          >
            {t('bridgeIntro.openAgain')}
          </QuietLink>
        </Box>
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell key='offer' progress={PROGRESS} onSwipeForward={skip}>
      <Box sx={{ mt: 2, mb: 2, ...enter(0) }}>
        <BridgeVignette />
      </Box>
      <OnboardingHeading
        title={t('bridgeIntro.title')}
        subtitle={t('bridgeIntro.subtitle')}
      />
      <Rows component='ul'>
        {BENEFITS.map(({ icon, key }) => (
          <Row
            key={key}
            marker={icon}
            title={t(`bridgeIntro.benefits.${key}.title`)}
            body={t(`bridgeIntro.benefits.${key}.body`)}
          />
        ))}
      </Rows>
      <Box sx={{ textAlign: 'center', ...enter(180) }}>
        <Button
          size='lg'
          fullWidth
          onClick={openBridge}
          endDecorator={<LaunchRounded />}
          sx={authButtonSx}
        >
          {t('bridgeIntro.setUp')}
        </Button>
        <QuietLink onClick={skip} sx={{ minHeight: 44, mt: 1 }}>
          {t('bridgeIntro.skip')}
        </QuietLink>
      </Box>
    </OnboardingShell>
  )
}

export default BridgeIntroView
