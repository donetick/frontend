import { Capacitor } from '@capacitor/core'
import { SettingsOutlined } from '@mui/icons-material'
import { Avatar, Box, Button, IconButton, Link, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import Cookies from 'js-cookie'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth.jsx'
import { useResource } from '../../queries/ResourceQueries'
import { useUserProfile } from '../../queries/UserQueries.jsx'
import { useNotification } from '../../service/NotificationProvider'
import { apiClient } from '../../utils/ApiClient'
import { startSession } from '../../utils/AuthSession'
import { resolvePhotoURL } from '../../utils/Helpers'
import { getPendingInvite } from '../../utils/PendingInvite'
import { pathAfterLogin } from '../../utils/PostAuth'
import { buildChildUsername, getUserDisplayInfo } from '../../utils/UserHelpers'
import {
  AuthDivider,
  AuthPasswordField,
  AuthSubmitButton,
  AuthTextField,
  LegalLinks,
} from './AuthFields'
import AuthShell from './AuthShell'
import { authButtonSx } from './authStyles'
import MFAVerificationModal from './MFAVerificationModal'
import SocialAuthButtons, { hasSocialProviders } from './SocialAuthButtons'

const SegmentedControl = ({ onChange, options, value }) => (
  <Box
    role='tablist'
    sx={{
      display: 'flex',
      p: 0.5,
      gap: 0.5,
      borderRadius: '12px',
      bgcolor: 'neutral.softBg',
      mb: 2.5,
    }}
  >
    {options.map(option => {
      const selected = option.value === value
      return (
        <Box
          key={option.value}
          component='button'
          type='button'
          role='tab'
          aria-selected={selected}
          onClick={() => onChange(option.value)}
          sx={{
            flex: 1,
            border: 'none',
            cursor: 'pointer',
            borderRadius: '9px',
            py: 1,
            fontSize: '0.875rem',
            fontFamily: 'inherit',
            fontWeight: 600,
            color: selected ? 'text.primary' : 'text.secondary',
            bgcolor: selected ? 'background.surface' : 'transparent',
            boxShadow: selected ? 'xs' : 'none',
            transition: 'background-color 180ms ease, color 180ms ease',
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.500',
              outlineOffset: '2px',
            },
          }}
        >
          {option.label}
        </Box>
      )
    })}
  </Box>
)

const LoginView = () => {
  const { t } = useTranslation('auth')
  // Use React Query client directly to invalidate the user profile query
  const queryClient = useQueryClient()
  const { data: userProfile } = useUserProfile()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [mfaModalOpen, setMfaModalOpen] = useState(false)
  const [mfaSessionToken, setMfaSessionToken] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Child login state
  const [loginType, setLoginType] = useState('primary')
  const [parentUsername, setParentUsername] = useState('')
  const [childName, setChildName] = useState('')

  // Clear fields when switching login modes
  const handleLoginModeChange = newValue => {
    setLoginType(newValue)
    setUsername('')
    setParentUsername('')
    setChildName('')
    setPassword('')
  }
  const { data: resource } = useResource()
  const { showError } = useNotification()
  const { isAuthenticated, login: authLogin, user } = useAuth()
  const Navigate = useNavigate()
  useEffect(() => {
    if (isAuthenticated && user) {
      // An already-signed-in visitor who lands here from a deep link (a circle
      // invite, for example) still has to end up where they were headed.
      const redirectUrl = Cookies.get('ca_redirect')
      if (redirectUrl && redirectUrl !== '/') {
        Cookies.remove('ca_redirect')
        Navigate(redirectUrl, { replace: true })
      } else {
        Navigate('/', { replace: true })
      }
    }
  }, [isAuthenticated, user, Navigate])
  const handleSubmit = async e => {
    e.preventDefault()

    // Validation for child login
    if (loginType === 'sub') {
      if (!parentUsername.trim()) {
        showError({
          title: t('validationError'),
          message: t('primaryUsernameRequired'),
        })
        return
      }
      if (!childName.trim()) {
        showError({
          title: t('validationError'),
          message: t('subNameRequired'),
        })
        return
      }
    } else {
      if (!username.trim()) {
        showError({
          title: t('validationError'),
          message: t('usernameRequired'),
        })
        return
      }
    }

    if (!password) {
      showError({
        title: t('validationError'),
        message: t('passwordRequired'),
      })
      return
    }

    // Determine the actual username to send
    const actualUsername =
      loginType === 'sub'
        ? buildChildUsername(parentUsername, childName)
        : username

    setIsSubmitting(true)
    let result
    try {
      result = await authLogin({ username: actualUsername, password })
    } catch (error) {
      showError({
        title: t('loginFailed'),
        message: error?.message || t('genericError'),
      })
      return
    } finally {
      setIsSubmitting(false)
    }

    if (result.success) {
      if (result.data?.mfaRequired) {
        setMfaSessionToken(result.data.sessionToken)
        setMfaModalOpen(true)
        return
      }

      // Refetch user profile after successful login
      queryClient.refetchQueries({ queryKey: ['userProfile'] })

      const redirectUrl = Cookies.get('ca_redirect')
      if (redirectUrl && redirectUrl !== '/') {
        Cookies.remove('ca_redirect')
        Navigate(redirectUrl, { replace: true })
      } else {
        Navigate('/', { replace: true })
      }
    } else {
      showError({
        title: t('loginFailed'),
        message: result.error || t('genericError'),
      })
    }
  }

  const continueAsCurrentUser = () => {
    queryClient.invalidateQueries({ queryKey: ['userProfile'] }).then(() => {
      Navigate(pathAfterLogin(), { replace: true })
    })
  }

  const handleMFASuccess = async data => {
    // Save all tokens including refresh tokens
    await startSession({
      accessToken: data.token,
      accessTokenExpiry: data.expire,
      refreshToken: data.refresh_token,
      refreshTokenExpiry: data.refresh_token_expiry,
    })

    setMfaModalOpen(false)
    setMfaSessionToken('')

    // Refetch user profile after MFA success
    queryClient.invalidateQueries({ queryKey: ['userProfile'] })

    const redirectUrl = Cookies.get('ca_redirect')
    if (redirectUrl) {
      Cookies.remove('ca_redirect')
      Navigate(redirectUrl, { replace: true })
    } else {
      Navigate('/', { replace: true })
    }
  }

  const handleMFAError = errorMessage => {
    showError({
      title: t('mfaFailed'),
      message: errorMessage,
    })
  }

  const handleMFAClose = () => {
    setMfaModalOpen(false)
    setMfaSessionToken('')
  }

  const handleForgotPassword = () => {
    Navigate('/forgot-password')
  }
  const displayName = userProfile?.displayName || userProfile?.username
  const hasSocialOptions =
    hasSocialProviders() || Boolean(resource?.identity_provider?.client_id)

  return (
    <AuthShell
      title={userProfile ? t('welcomeBack') : t('signIn')}
      subtitle={
        getPendingInvite()
          ? t('pendingInviteSubtitle')
          : userProfile
            ? t('pickUpWhereLeftOff')
            : t('signInToContinueSubtitle')
      }
      logoSize={0}
      footer={<LegalLinks />}
      action={
        Capacitor.isNativePlatform() ? (
          <IconButton
            variant='plain'
            color='neutral'
            aria-label={t('serverSettings')}
            onClick={() => Navigate('/login/settings')}
          >
            <SettingsOutlined />
          </IconButton>
        ) : null
      }
    >
      {userProfile ? (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <Avatar
            src={resolvePhotoURL(userProfile?.image)}
            alt={displayName}
            sx={{ width: 88, height: 88 }}
          />
          <Box sx={{ textAlign: 'center' }}>
            <Typography level='title-md'>{displayName}</Typography>
            {getUserDisplayInfo(userProfile).userType === 'child' && (
              <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
                {t('subAccount')}
              </Typography>
            )}
          </Box>

          <Button
            fullWidth
            size='lg'
            sx={{ ...authButtonSx, mt: 1 }}
            onClick={continueAsCurrentUser}
          >
            {t('continueAs', { name: displayName })}
          </Button>
          <Button
            fullWidth
            size='lg'
            variant='plain'
            color='neutral'
            sx={authButtonSx}
            onClick={() => apiClient.handleLogout()}
          >
            {t('useDifferentAccount')}
          </Button>
        </Box>
      ) : (
        <Box
          component='form'
          onSubmit={handleSubmit}
          sx={{ display: 'flex', flexDirection: 'column' }}
        >
          <SegmentedControl
            value={loginType}
            onChange={handleLoginModeChange}
            options={[
              { value: 'primary', label: t('primaryAccount') },
              { value: 'sub', label: t('subAccount') },
            ]}
          />

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {loginType === 'primary' ? (
              <AuthTextField
                label={t('username')}
                id='username'
                name='username'
                autoComplete='username'
                placeholder={t('yourUsername')}
                autoFocus
                value={username}
                onChange={e => setUsername(e.target.value)}
              />
            ) : (
              <>
                <AuthTextField
                  label={t('primaryAccountUsernameLabel')}
                  id='parentUsername'
                  name='parentUsername'
                  autoComplete='username'
                  placeholder={t('primaryUsernamePlaceholder')}
                  autoFocus
                  value={parentUsername}
                  onChange={e => setParentUsername(e.target.value)}
                />
                <AuthTextField
                  label={t('subAccountNameLabel')}
                  id='childName'
                  name='childName'
                  placeholder={t('subNamePlaceholder')}
                  value={childName}
                  onChange={e => setChildName(e.target.value)}
                />
              </>
            )}

            <Box>
              <AuthPasswordField
                id='password'
                name='password'
                autoComplete='current-password'
                label={t('passwordLabel')}
                placeholder={t('loginPasswordPlaceholder')}
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                <Link
                  component='button'
                  type='button'
                  level='body-sm'
                  underline='hover'
                  onClick={handleForgotPassword}
                >
                  {t('forgotPassword')}
                </Link>
              </Box>
            </Box>
          </Box>

          <AuthSubmitButton loading={isSubmitting} sx={{ mt: 3 }}>
            {loginType === 'sub' ? t('signInAsSubAccount') : t('signIn')}
          </AuthSubmitButton>
        </Box>
      )}

      {hasSocialOptions && <AuthDivider>{t('orContinueWith')}</AuthDivider>}

      {hasSocialOptions && <SocialAuthButtons />}

      {!userProfile && !resource?.is_user_creation_disabled && (
        <Typography
          level='body-sm'
          sx={{ mt: 3, textAlign: 'center', color: 'text.secondary' }}
        >
          {t('dontHaveAccount')}{' '}
          <Link
            component='button'
            type='button'
            level='body-sm'
            fontWeight={600}
            underline='hover'
            onClick={() => Navigate('/signup')}
          >
            {t('createOne')}
          </Link>
        </Typography>
      )}

      <MFAVerificationModal
        open={mfaModalOpen}
        onClose={handleMFAClose}
        sessionToken={mfaSessionToken}
        onSuccess={handleMFASuccess}
        onError={handleMFAError}
      />
    </AuthShell>
  )
}

export default LoginView
