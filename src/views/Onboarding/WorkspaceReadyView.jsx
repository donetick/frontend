import { CheckRounded } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { TEMPLATE_ENTRY_POINT } from '../../data/taskTemplates'
import Logo from '../../Logo'
import { useUserProfile } from '../../queries/UserQueries'
import { isOfficialDonetickInstance } from '../../utils/FeatureToggle'
import { isPlusAccount } from '../../utils/Helpers'
import {
  isNativePurchasePlatform,
  NATIVE_PAYWALL_INVOKER,
  presentNativePaywall,
} from '../../utils/NativePaywall'
import { haptic } from '../../utils/Onboarding'
import { authButtonSx } from '../Authorization/authStyles'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

const READY_KEYS = [
  'workspaceReady.readyShared',
  'workspaceReady.readyRecurring',
  'workspaceReady.readyCapture',
  'workspaceReady.readyReminders',
]

/**
 * The beat between signing up and landing in an empty task list: the account is
 * made, so say so. Everything listed here is already switched on for a free
 * account — the upgrade offer comes after, never in place of it.
 */
const WorkspaceReadyView = () => {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  // Set when an admin has just let this user into an existing circle.
  const { circleName, joinedCircle } = useLocation().state ?? {}
  const queryClient = useQueryClient()
  const { data: userProfile } = useUserProfile()
  const [busy, setBusy] = useState(false)

  const enterApp = () => navigate('/', { replace: true })
  // This screen is replaced, so the library has to be told where closing goes.
  const enterTemplates = () =>
    navigate(`/templates?from=${TEMPLATE_ENTRY_POINT.ONBOARDING}`, {
      replace: true,
      state: { closeTo: '/' },
    })

  useEffect(() => {
    track('onboarding_step_viewed', { step: 'ready' })
  }, [])

  /**
   * Shows the configured RevenueCat offering, then continues into the app
   * whatever the outcome — dismissing the paywall is the "continue free" path,
   * and a missing offering or a store hiccup must never trap a new user here.
   */
  const showOnboardingPaywall = async () => {
    // Joining a Plus circle already gives them Plus.
    if (isPlusAccount(userProfile)) return
    const isDonetickDotCom = await isOfficialDonetickInstance()
    if (!isDonetickDotCom || !isNativePurchasePlatform() || !userProfile?.id)
      return

    const result = await presentNativePaywall({
      appUserID: userProfile.id,
      invoker: NATIVE_PAYWALL_INVOKER.ONBOARDING,
    })
    if (!result) return

    const { Purchases } = await import('@revenuecat/purchases-capacitor')
    const { customerInfo } = await Purchases.getCustomerInfo()
    if (customerInfo.entitlements.active['Donetick Plus']) {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] })
    }
  }

  const handleContinue = async enter => {
    setBusy(true)
    haptic('medium')
    try {
      await showOnboardingPaywall()
    } catch (error) {
      console.log('Paywall skipped:', error)
    } finally {
      setBusy(false)
      track('onboarding_completed')
      enter()
    }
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
        pb: 3,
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
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 1.5,
            mb: 4,
            animation: `readyIn 520ms ${EASE} both`,
            '@keyframes readyIn': {
              from: { opacity: 0, transform: 'translateY(12px)' },
              to: { opacity: 1, transform: 'none' },
            },
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        >
          <Box
            sx={{
              position: 'relative',
              display: 'grid',
              placeItems: 'center',
              '&::before': {
                content: '""',
                position: 'absolute',
                width: 170,
                height: 170,
                borderRadius: '50%',
                bgcolor: 'primary.softBg',
                opacity: 0.6,
                filter: 'blur(30px)',
              },
              '& > *': { position: 'relative' },
            }}
          >
            <Logo size='84px' />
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
            {userProfile?.displayName
              ? t('workspaceReady.allSetNamed', {
                  name: userProfile.displayName.split(' ')[0],
                })
              : t('workspaceReady.allSet')}
          </Typography>
          <Typography
            level='body-md'
            sx={{ color: 'text.secondary', maxWidth: '30ch' }}
          >
            {joinedCircle
              ? circleName
                ? t('workspaceReady.joinedNamed', { name: circleName })
                : t('workspaceReady.joined')
              : t('workspaceReady.subtitle')}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {READY_KEYS.map((key, index) => (
            <Box
              key={key}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                px: 1.75,
                py: 1.25,
                borderRadius: '14px',
                bgcolor: 'background.surface',
                border: '1px solid',
                borderColor: 'divider',
                // Each line checks itself off in turn: the small "it's done"
                // beat this screen exists for.
                animation: `readyTick 460ms ${EASE} ${180 + index * 120}ms both`,
                '@keyframes readyTick': {
                  from: { opacity: 0, transform: 'translateY(10px)' },
                  to: { opacity: 1, transform: 'none' },
                },
                '@media (prefers-reduced-motion: reduce)': {
                  animation: 'none',
                },
              }}
            >
              <Box
                sx={{
                  flex: '0 0 auto',
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  bgcolor: 'success.500',
                  color: 'common.white',
                  '& svg': { fontSize: '1rem' },
                }}
              >
                <CheckRounded />
              </Box>
              <Typography level='body-sm' sx={{ fontWeight: 600 }}>
                {t(key)}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>

      <Box sx={{ width: '100%', maxWidth: 420 }}>
        <Button
          size='lg'
          fullWidth
          loading={busy}
          onClick={() => handleContinue(enterApp)}
          sx={authButtonSx}
        >
          {t('workspaceReady.continue')}
        </Button>
        {/* The circle they joined already has its tasks. */}
        {!joinedCircle && (
          <Button
            variant='plain'
            color='neutral'
            size='lg'
            fullWidth
            disabled={busy}
            onClick={() => handleContinue(enterTemplates)}
            sx={{ ...authButtonSx, mt: 1 }}
          >
            {t('workspaceReady.startFromTemplate')}
          </Button>
        )}
      </Box>
    </Box>
  )
}

export default WorkspaceReadyView
