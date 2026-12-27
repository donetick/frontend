import { Box, Button, CircularProgress } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { TEMPLATE_ENTRY_POINT } from '../../data/taskTemplates'
import Logo from '../../Logo'
import { useChores } from '../../queries/ChoreQueries'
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
import { IconHalo, OnboardingHeading, OnboardingShell } from './OnboardingParts'
import { useTickedTasks } from './useTickedTasks'
import WeekPreview, { WeekStrip } from './WeekPreview'

/**
 * The last screen of setup, before the upgrade offer. Shows people the tasks
 * they just added; with none, or in a circle they joined, it says what is next.
 */
const WorkspaceReadyView = () => {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  // Set when an admin has just let this user into an existing circle.
  const { circleName, joinedCircle } = useLocation().state ?? {}
  const queryClient = useQueryClient()
  const { data: userProfile, isLoading: isProfileLoading } = useUserProfile()
  const { data: chores, isError, isPending } = useChores()
  const [busy, setBusy] = useState(null)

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

  const handleContinue = async destination => {
    setBusy(destination)
    haptic('medium')
    try {
      await showOnboardingPaywall()
    } catch (error) {
      console.log('Paywall skipped:', error)
    } finally {
      setBusy(null)
      track('onboarding_completed')
      if (destination === 'templates') enterTemplates()
      else enterApp()
    }
  }

  // In a circle of their own, their list is what they just added.
  const {
    isDone,
    tasks: ownTasks,
    toggle,
  } = useTickedTasks(
    (chores?.res ?? []).filter(
      chore => !chore.createdBy || chore.createdBy === userProfile?.id,
    ),
  )
  // Only someone starting out has a list to load.
  const isLoadingTasks = !joinedCircle && (isPending || isProfileLoading)
  const hasTasks = !joinedCircle && ownTasks.length > 0

  const heading = () => {
    if (joinedCircle) {
      return {
        title: circleName
          ? t('workspaceReady.joinedTitleNamed', { name: circleName })
          : t('workspaceReady.joinedTitle'),
        subtitle: t('workspaceReady.joinedSubtitle'),
      }
    }
    if (hasTasks) {
      return {
        title: ownTasks.some(task => task.nextDueDate)
          ? t('workspaceReady.weekTitle')
          : t('workspaceReady.emptyTitle'),
        subtitle: t('workspaceReady.weekSubtitle'),
      }
    }
    // Couldn't load the list, or tell whose it is: don't claim it is empty.
    if (isError || !userProfile) return { title: t('workspaceReady.allSet') }
    return {
      title: t('workspaceReady.emptyTitle'),
      subtitle: t('workspaceReady.emptySubtitle'),
    }
  }

  if (isLoadingTasks && !isError) {
    return (
      <OnboardingShell progress={100}>
        <CircularProgress sx={{ alignSelf: 'center' }} />
      </OnboardingShell>
    )
  }

  // Nobody with a list needs a routine; someone without one does, first.
  const offersRoutine = !joinedCircle && !hasTasks
  const enterButton = (
    <Button
      size='lg'
      fullWidth
      variant={offersRoutine ? 'plain' : 'solid'}
      color={offersRoutine ? 'neutral' : 'primary'}
      loading={busy === 'app'}
      disabled={Boolean(busy)}
      onClick={() => handleContinue('app')}
      sx={authButtonSx}
    >
      {joinedCircle
        ? t('workspaceReady.seeTasks')
        : t('workspaceReady.continue')}
    </Button>
  )

  const buttons = (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {offersRoutine && (
        <Button
          size='lg'
          fullWidth
          loading={busy === 'templates'}
          disabled={Boolean(busy)}
          onClick={() => handleContinue('templates')}
          sx={authButtonSx}
        >
          {t('workspaceReady.startFromTemplate')}
        </Button>
      )}
      {enterButton}
    </Box>
  )

  if (hasTasks) {
    return (
      <OnboardingShell progress={100} footer={buttons}>
        {ownTasks.some(task => task.nextDueDate) && (
          <WeekStrip tasks={ownTasks} />
        )}
        <OnboardingHeading {...heading()} />
        <WeekPreview isDone={isDone} tasks={ownTasks} onToggle={toggle} />
      </OnboardingShell>
    )
  }

  return (
    <OnboardingShell progress={100}>
      <IconHalo>
        <Logo size='84px' />
      </IconHalo>
      <OnboardingHeading {...heading()} />
      {buttons}
    </OnboardingShell>
  )
}

export default WorkspaceReadyView
