import { Check, Star } from '@mui/icons-material'
import { Box, Card, Chip, Divider, Radio, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../analytics'
import useHouseholdShape from '../hooks/useHouseholdShape'
import { useNotification } from '../service/NotificationProvider'
import {
  FREE_CIRCLE_MEMBER_LIMIT,
  FREE_PROJECT_LIMIT,
  FREE_QUICK_FILTER_LIMIT,
} from '../utils/entitlements'
import { GetSubscriptionSession } from '../utils/Fetcher'
import AppModal from './common/AppModal'
import ModalActions from './common/ModalActions'

// Opening line, keyed to the gate the user just hit. Falls back to the generic
// pitch when the modal is opened from Settings rather than from a blocked action.
const REASON_KEYS = {
  advanced_reminders: 'subscription.reasonAdvancedReminders',
  reminder_channels: 'subscription.reasonReminderChannels',
  history_window: 'subscription.reasonHistoryWindow',
  thing_triggers: 'subscription.reasonThingTriggers',
  project_limit: 'subscription.reasonProjectLimit',
  quick_filter_limit: 'subscription.reasonQuickFilterLimit',
  file_upload: 'subscription.reasonFileUpload',
  calendar_sync: 'subscription.reasonCalendarSync',
  circle_member_limit: 'subscription.reasonCircleMemberLimit',
}

// Benefits ordered to match how the user actually lives: a shared household
// buys "nobody argues about whose turn it was", a solo user buys "I stop
// forgetting". Everything after the first two is the same generic list — only
// the lead changes, because only the lead gets read.
const HOUSEHOLD_LEAD_FEATURES = {
  shared: [
    'subscription.benefitTakingTurns',
    'subscription.benefitRealtimeSync',
  ],
  solo: ['subscription.benefitReminders', 'subscription.benefitHistory'],
}

const SubscriptionModal = ({ invoker, onClose, open, reason }) => {
  const { t } = useTranslation('settings')
  const [selectedPlan, setSelectedPlan] = useState('yearly')
  const [isLoading, setIsLoading] = useState(false)
  const { showError } = useNotification()
  const household = useHouseholdShape()

  useEffect(() => {
    if (!open) return
    const source = invoker ?? reason ?? 'unknown'
    track('paywall_shown', { provider: 'stripe', invoker: source })
    track('paywall_viewed', { provider: 'stripe', source })
  }, [invoker, open, reason])

  // PRICES ARE PLACEHOLDERS — monthly is not yet confirmed and no Stripe
  // price/product has been created for it. The backend currently mints a
  // Checkout session for the annual plan regardless of what is selected here
  // (see GetSubscriptionSession), so monthly must stay disabled until both the
  // price and a plan-aware endpoint exist.
  const MONTHLY_PLACEHOLDER_PRICE = '$4.99'
  const MONTHLY_ENABLED = false

  const plans = {
    yearly: {
      price: '$39.00',
      period: t('subscription.perYear'),
      // Shown against the monthly price so annual reads as the better value.
      savings: MONTHLY_ENABLED ? t('subscription.bestValue') : null,
      popular: true,
    },
    ...(MONTHLY_ENABLED
      ? {
          monthly: {
            price: MONTHLY_PLACEHOLDER_PRICE,
            period: t('subscription.perMonth'),
            savings: null,
          },
        }
      : {}),
  }

  const features = [
    ...(HOUSEHOLD_LEAD_FEATURES[household] ?? []).map(key => t(key)),
    t('subscription.featureNotifications'),
    t('subscription.featureRichText'),
    t('subscription.featureThingTriggers'),
    t('subscription.featureApiTokens'),
    t('subscription.featureImageUploads'),
    t('subscription.featureAutomation'),
  ]

  const handleSubscribe = async () => {
    setIsLoading(true)
    try {
      // Call the backend with the selected plan
      const response = await GetSubscriptionSession()

      if (!response.ok) {
        throw new Error(t('subscription.sessionFailed'))
      }

      const data = await response.json()

      // Redirect to Stripe
      if (data.sessionURL) {
        // Fired on intent, not on completion: this navigates away to Stripe
        // and the success return is handled by PaymentSuccessView, so this is
        // the last moment the modal's own context (which plan was selected,
        // which gate opened it) still exists.
        track('trial_started', {
          provider: 'stripe',
          source: invoker ?? reason ?? 'unknown',
          plan: selectedPlan === 'monthly' ? 'monthly' : 'yearly',
        })
        window.location.href = data.sessionURL
      } else {
        throw new Error('No session URL received')
      }
    } catch (error) {
      console.error('Subscription error:', error)
      showError({
        title: t('subscription.errorTitle'),
        message: t('subscription.errorMessage'),
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title={t('overview.upgrade.title')}
      description={t(REASON_KEYS[reason] ?? 'subscription.description', {
        // So the limit copy can never drift from the limits themselves.
        projectLimit: FREE_PROJECT_LIMIT,
        filterLimit: FREE_QUICK_FILTER_LIMIT,
        memberLimit: FREE_CIRCLE_MEMBER_LIMIT,
      })}
      size='lg'
      closeOnBackdrop={!isLoading}
      closeOnEscape={!isLoading}
      footer={
        <ModalActions
          stackOnMobile
          secondary={{
            label: t('accountSettings.cancel'),
            onClick: onClose,
            disabled: isLoading,
          }}
          primary={{
            label: t('subscription.subscribe'),
            onClick: handleSubscribe,
            loading: isLoading,
          }}
        />
      }
    >
      {/* Features List */}
      <Box sx={{ mb: 2 }}>
        <Typography level='title-lg' sx={{ mb: 2 }}>
          {t('subscription.whatsIncluded')}
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {features.map((feature, index) => (
            <Box
              key={index}
              sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
            >
              <Check color='success' sx={{ fontSize: 20 }} />
              <Typography level='body-md'>{feature}</Typography>
            </Box>
          ))}
        </Box>
      </Box>
      <Divider sx={{ my: 3 }} />

      {/* Plan Selection */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2, mb: 4 }}>
        {Object.entries(plans).map(([key, plan]) => (
          <Card
            component='label'
            htmlFor={`subscription-plan-${key}`}
            key={key}
            color={selectedPlan === key ? 'primary' : 'neutral'}
            onClick={() => setSelectedPlan(key)}
            sx={{
              width: '100%',
              minHeight: 48,
              maxHeight: 64,
              cursor: 'pointer',
              transition: 'all 0.2s',
              mb: 0.2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              px: 2.5,
              py: 1.2,
              position: 'relative',
              overflow: 'visible',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                justifyContent: 'flex-start',
                width: '100%',
              }}
            >
              <Radio
                id={`subscription-plan-${key}`}
                checked={selectedPlan === key}
                onChange={() => setSelectedPlan(key)}
                value={key}
                name='subscription-plan'
                color='primary'
                sx={{ mr: 1 }}
              />
              <Typography level='body-md' sx={{ fontWeight: 600 }}>
                {t(
                  `subscription.plan${key.charAt(0).toUpperCase()}${key.slice(1)}`,
                )}
              </Typography>
              <Typography level='body-sm' sx={{ fontWeight: 500, ml: 1 }}>
                {plan.price}
                <span style={{ color: '#888', fontWeight: 400 }}>
                  {' '}
                  / {plan.period}
                </span>
              </Typography>
            </Box>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.5,
                position: 'absolute',
                right: 16,
                top: -18,
              }}
            >
              {plan.popular && (
                <Chip
                  variant='solid'
                  color='warning'
                  size='sm'
                  startDecorator={<Star />}
                  sx={{
                    fontWeight: 600,
                    fontSize: 12,
                    px: 1,
                    py: 0.1,
                    boxShadow: 2,
                    mt: 0.8,
                  }}
                >
                  {t('subscription.mostPopular')}
                </Chip>
              )}
              {plan.savings && (
                <Chip
                  variant='soft'
                  color='success'
                  size='sm'
                  sx={{
                    fontWeight: 600,
                    fontSize: 12,
                    px: 1,
                    py: 0.1,
                    boxShadow: 2,
                    mt: 0.8,
                  }}
                >
                  {plan.savings}
                </Chip>
              )}
            </Box>
          </Card>
        ))}
      </Box>

      {/* Footer. The trial-reminder promise is the single highest-value line
          on a paywall: "I'll forget to cancel" is the objection, and saying
          we'll warn them removes it. */}
      <Typography
        level='body-xs'
        color='neutral'
        sx={{ textAlign: 'center', mt: 3 }}
      >
        {t('subscription.trialReminderNotice')}
      </Typography>
      <Typography
        level='body-xs'
        color='neutral'
        sx={{ textAlign: 'center', mt: 0.5 }}
      >
        {t('subscription.cancelAnytime')}
      </Typography>
    </AppModal>
  )
}

SubscriptionModal.propTypes = {
  invoker: PropTypes.string,
  onClose: PropTypes.func.isRequired,
  open: PropTypes.bool.isRequired,
  reason: PropTypes.string,
}

export default SubscriptionModal
