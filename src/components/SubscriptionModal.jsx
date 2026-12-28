import { Check, Star } from '@mui/icons-material'
import { Box, Card, Chip, Divider, Radio, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { track } from '../analytics'
import { useCircleLimits } from '../hooks/useCircleLimits'
import { useNotification } from '../service/NotificationProvider'
import { rememberCircleCheckout } from '../utils/CheckoutReturn'
import {
  DEFAULT_CIRCLE_LIMITS,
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
  task_summaries: 'subscription.reasonTaskSummaries',
  reminder_channels: 'subscription.reasonReminderChannels',
  history_window: 'subscription.reasonHistoryWindow',
  thing_triggers: 'subscription.reasonThingTriggers',
  project_limit: 'subscription.reasonProjectLimit',
  quick_filter_limit: 'subscription.reasonQuickFilterLimit',
  file_upload: 'subscription.reasonFileUpload',
  calendar_sync: 'subscription.reasonCalendarSync',
  circle_member_limit: 'subscription.reasonCircleMemberLimit',
}

const SubscriptionModal = ({ invoker, onClose, open, reason }) => {
  const { t } = useTranslation('settings')
  const limits = useCircleLimits() ?? DEFAULT_CIRCLE_LIMITS
  const [selectedPlan, setSelectedPlan] = useState('yearly')
  const [isLoading, setIsLoading] = useState(false)
  const { showError } = useNotification()

  useEffect(() => {
    if (!open) return
    track('paywall_shown', {
      provider: 'stripe',
      invoker: invoker ?? reason ?? 'unknown',
    })
  }, [invoker, open, reason])

  const plans = {
    yearly: {
      price: '$39.00',
      period: 'year',
      total: '$39.00/year',
      // savings: 'Save $20.88',
      // popular: true,
    },
    // monthly: {
    //   price: '$4.99',
    //   period: 'month',
    //   total: '$4.99/month',
    //   savings: null,
    // },
  }

  const features = [
    t('subscription.featureNotifications'),
    t('subscription.featureRichText'),
    t('subscription.featureThingTriggers'),
    t('subscription.featureApiTokens'),
    t('subscription.featureCircle', { plus: limits.plus }),
    t('subscription.featureAutomation'),
    // 'Unlimited task history',
    // 'Unlimited things history',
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
        rememberCircleCheckout(reason === 'circle_member_limit')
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
        memberLimit: limits.free,
        plus: limits.plus,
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

      {/* Footer */}
      <Typography
        level='body-xs'
        color='neutral'
        sx={{ textAlign: 'center', mt: 3 }}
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
