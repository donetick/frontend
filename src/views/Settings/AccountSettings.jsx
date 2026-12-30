import { Box, Button } from '@mui/joy'
import { Purchases } from '@revenuecat/purchases-capacitor'
import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import SubscriptionModal from '../../components/SubscriptionModal'
import { AUTH_PROVIDER } from '../../constants/authProvider'
import { useLocalization } from '../../contexts/LocalizationContext'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { CancelSubscription, UpdatePassword } from '../../utils/Fetcher'
import {
  isNativePurchasePlatform,
  NATIVE_PAYWALL_INVOKER,
  presentNativePaywall,
} from '../../utils/NativePaywall'
import LoadingComponent from '../components/Loading'
import NativeCancelSubscriptionModal from '../Modals/Inputs/NativeCancelSubscriptionModal'
import PassowrdChangeModal from '../Modals/Inputs/PasswordChangeModal'
import UserDeletionModal from '../Modals/Inputs/UserDeletionModal'
import SettingsLayout from './SettingsLayout'
import SettingsRow, { SettingsRows } from './SettingsRow'

const AccountSettings = () => {
  const { t } = useTranslation('settings')
  const { data: userProfile } = useUserProfile()
  const queryClient = useQueryClient()
  const { showNotification } = useNotification()
  const { fmt } = useLocalization()
  const navigate = useNavigate()

  const [changePasswordModal, setChangePasswordModal] = useState(false)
  const [subscriptionModal, setSubscriptionModal] = useState(false)
  const [userDeletionModal, setUserDeletionModal] = useState(false)
  const [nativeCancelModal, setNativeCancelModal] = useState(false)
  const [isPurchasing, setIsPurchasing] = useState(false)

  if (!userProfile) return <LoadingComponent />

  const subscriptionIsActive = userProfile.subscription === 'active'
  const subscriptionIsCancelled = userProfile.subscription === 'cancelled'
  const expirationIsFuture = moment(userProfile.expiration).isAfter(moment())
  const subscriptionStatus = subscriptionIsActive
    ? t('accountSettings.plus')
    : subscriptionIsCancelled && expirationIsFuture
      ? t('accountSettings.plusUntil', {
          date: fmt.date(userProfile.expiration),
        })
      : t('accountSettings.free')

  const subscriptionDetails = subscriptionIsActive
    ? t('accountSettings.activeDescription', {
        date: fmt.date(userProfile.expiration),
      })
    : subscriptionIsCancelled
      ? t('accountSettings.cancelledDescription', {
          date: fmt.date(userProfile.expiration),
        })
      : t('accountSettings.freeDescription')

  // Self-hosted instances let you set a password straight from here; on
  // donetick.com the change goes through the emailed reset link instead.
  const isSelfHosted = import.meta.env.VITE_IS_SELF_HOSTED === 'true'
  const authProvider = userProfile.provider ?? AUTH_PROVIDER.DONETICK
  const hasLocalPassword = authProvider === AUTH_PROVIDER.DONETICK
  // Child accounts have no email, so there is nowhere to send a reset link --
  // their password is managed by the parent from Sub-accounts settings.
  const canEmailReset = Boolean(userProfile.email)
  const canChangePassword = hasLocalPassword && (isSelfHosted || canEmailReset)
  const externalProviderName =
    authProvider === AUTH_PROVIDER.GOOGLE
      ? t('accountSettings.providerGoogle')
      : authProvider === AUTH_PROVIDER.APPLE
        ? t('accountSettings.providerApple')
        : t('accountSettings.providerSso')

  const showPurchaseError = error => {
    if (error?.code === '1') return

    const errorKeys = {
      2: 'storeConnection',
      3: 'notAllowed',
      4: 'unavailable',
      5: 'alreadyProcessed',
      6: 'receiptMissing',
      7: 'networkError',
      8: 'invalidReceipt',
      9: 'pending',
    }
    const key = errorKeys[error?.code]
    showNotification({
      type: error?.code === '9' ? 'warning' : 'error',
      message: key
        ? t(`accountSettings.purchase.${key}`)
        : t('accountSettings.purchase.failed', {
            error: error?.message || t('accountSettings.purchase.unknownError'),
          }),
    })
  }

  const handleUpgrade = async () => {
    if (!isNativePurchasePlatform()) {
      setSubscriptionModal(true)
      return
    }

    setIsPurchasing(true)
    try {
      await presentNativePaywall({
        appUserID: userProfile.id,
        invoker: NATIVE_PAYWALL_INVOKER.ACCOUNT_SETTINGS,
      })

      const { customerInfo } = await Purchases.getCustomerInfo()
      if (customerInfo.entitlements.active['Donetick Plus']) {
        await queryClient.invalidateQueries({ queryKey: ['userProfile'] })
        showNotification({
          type: 'success',
          message: t('accountSettings.purchase.success'),
        })
      }
    } catch (error) {
      showPurchaseError(error)
    } finally {
      setIsPurchasing(false)
    }
  }

  const handlePasswordChange = async password => {
    setChangePasswordModal(false)
    if (!password) return

    const response = await UpdatePassword(password)
    showNotification({
      type: response.ok ? 'success' : 'error',
      message: response.ok
        ? t('accountSettings.passwordChanged')
        : t('accountSettings.passwordChangeFailed'),
    })
  }

  const handleCancelSubscription = async action => {
    setNativeCancelModal(false)
    if (action !== 'desktop') return

    const response = await CancelSubscription()
    if (response.ok) {
      showNotification({
        type: 'success',
        message: t('accountSettings.subscriptionCancelled'),
      })
      await queryClient.invalidateQueries({ queryKey: ['userProfile'] })
      window.location.reload()
    } else {
      showNotification({
        type: 'error',
        message: t('accountSettings.subscriptionCancelFailed'),
      })
    }
  }

  return (
    <SettingsLayout title={t('accountSettings.title')}>
      <Box sx={{ display: 'grid', gap: 2 }}>
        <SettingsRows>
          <SettingsRow
            title={t('accountSettings.accountType', {
              type: subscriptionStatus,
            })}
            hint={subscriptionDetails}
          >
            {subscriptionIsActive ? (
              <Button
                variant='outlined'
                color='neutral'
                onClick={() => setNativeCancelModal(true)}
              >
                {t('accountSettings.cancel')}
              </Button>
            ) : (
              <Button loading={isPurchasing} onClick={handleUpgrade}>
                {t('accountSettings.upgrade')}
              </Button>
            )}
          </SettingsRow>
          <SettingsRow
            title={
              hasLocalPassword
                ? t('accountSettings.password')
                : t('accountSettings.passwordManagedBy', {
                    provider: externalProviderName,
                  })
            }
            hint={
              !hasLocalPassword
                ? t('accountSettings.passwordProviderDescription', {
                    provider: externalProviderName,
                  })
                : isSelfHosted
                  ? t('accountSettings.passwordLocalDescription')
                  : canEmailReset
                    ? t('accountSettings.passwordResetDescription')
                    : t('accountSettings.passwordNoEmailDescription')
            }
          >
            {canChangePassword && (
              <Button
                variant='outlined'
                color='neutral'
                onClick={() => {
                  if (isSelfHosted) {
                    setChangePasswordModal(true)
                    return
                  }
                  navigate('/forgot-password', {
                    state: {
                      email: userProfile.email,
                      returnTo: '/settings/account',
                    },
                  })
                }}
              >
                {isSelfHosted
                  ? t('accountSettings.changePassword')
                  : t('accountSettings.resetPassword')}
              </Button>
            )}
          </SettingsRow>
        </SettingsRows>
        <SettingsRows>
          <SettingsRow
            title={t('accountSettings.dangerZone')}
            hint={t('accountSettings.dangerZoneDescription')}
          >
            <Button
              variant='outlined'
              color='danger'
              onClick={() => setUserDeletionModal(true)}
            >
              {t('accountSettings.deleteAccount')}
            </Button>
          </SettingsRow>
        </SettingsRows>
      </Box>

      <SubscriptionModal
        open={subscriptionModal}
        invoker={NATIVE_PAYWALL_INVOKER.ACCOUNT_SETTINGS}
        onClose={() => setSubscriptionModal(false)}
      />

      {changePasswordModal && (
        <PassowrdChangeModal
          isOpen={changePasswordModal}
          onClose={handlePasswordChange}
        />
      )}

      <UserDeletionModal
        isOpen={userDeletionModal}
        onClose={success => {
          setUserDeletionModal(false)
          if (success) {
            showNotification({
              type: 'success',
              message: t('accountSettings.accountDeleted'),
            })
          }
        }}
        userProfile={userProfile}
      />

      <NativeCancelSubscriptionModal
        isOpen={nativeCancelModal}
        onClose={handleCancelSubscription}
      />
    </SettingsLayout>
  )
}

export default AccountSettings
