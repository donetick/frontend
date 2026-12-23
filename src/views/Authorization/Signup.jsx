import { Box, Link, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { track } from '../../analytics'
import { useAuth } from '../../hooks/useAuth.jsx'
import { useNotification } from '../../service/NotificationProvider'
import { signUp } from '../../utils/Fetcher'
import { getPendingInvite } from '../../utils/PendingInvite'
import { pathAfterSignup, trackSignupCompleted } from '../../utils/PostAuth'
import {
  getSignupUsernameError,
  nameFromEmail,
} from '../../utils/SignupIdentity'
import {
  AuthDivider,
  AuthPasswordField,
  AuthSubmitButton,
  AuthTextField,
  LegalLinks,
} from './AuthFields'
import AuthShell from './AuthShell'
import SocialAuthButtons, { hasSocialProviders } from './SocialAuthButtons'

const SignupView = () => {
  const { t } = useTranslation('auth')
  const Navigate = useNavigate()
  const queryClient = useQueryClient()
  const [displayName, setDisplayName] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [username, setUsername] = React.useState('')
  const [usernameError, setUsernameError] = React.useState('')
  const [passwordError, setPasswordError] = React.useState('')
  const [emailError, setEmailError] = React.useState('')
  const [displayNameError, setDisplayNameError] = React.useState('')
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const { showError } = useNotification()
  const { login: authLogin } = useAuth()

  React.useEffect(() => {
    track('onboarding_step_viewed', { step: 'signup' })
  }, [])

  // Sign-in goes through the auth context, not a bare fetch: it stores the
  // refresh token and updates the provider's own state, so the rest of the app
  // sees the new session without a reload.
  const handleLogin = async (username, password) => {
    const result = await authLogin({ username, password })
    if (!result.success) {
      showError({
        title: t('almostThere'),
        message: t('signupSignInFailed'),
      })
      Navigate('/login')
      return
    }

    trackSignupCompleted('email')
    queryClient.invalidateQueries({ queryKey: ['userProfile'] })
    Navigate(pathAfterSignup(), { replace: true })
  }

  const handleSignUpValidation = () => {
    setUsernameError(null)
    setPasswordError(null)
    setDisplayNameError(null)
    setEmailError(null)

    let isValid = true

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError(t('invalidEmail'))
      isValid = false
    }

    if (password.length < 8 || password.length > 64) {
      setPasswordError(t('passwordLength'))
      isValid = false
    }

    // Optional, but when given it must be letters, numbers and spaces (any
    // script).
    if (displayName.trim() && !/^[\p{L}\p{M}\p{N} ]+$/u.test(displayName)) {
      setDisplayNameError(t('displayNameChars'))
      isValid = false
    }

    const usernameErrorKey = getSignupUsernameError(username)
    if (usernameErrorKey) {
      setUsernameError(t(usernameErrorKey))
      isValid = false
    }

    return isValid
  }

  const handleSubmit = async e => {
    e.preventDefault()
    if (!handleSignUpValidation()) {
      return
    }
    setIsSubmitting(true)
    const name = displayName.trim() || nameFromEmail(email)
    signUp(username, password, name, email)
      .then(response => {
        if (response.status === 201) {
          handleLogin(username, password)
        } else if (response.status === 403) {
          showError({
            title: t('signupFailed'),
            message: t('signupDisabled'),
          })
        } else if (response.status === 500) {
          // The API reports a taken username and a taken email the same way.
          setUsernameError(t('usernameOrEmailTaken'))
        } else {
          response.json().then(res => {
            showError({
              title: t('signupFailed'),
              message: res.error || t('signupGenericError'),
            })
          })
        }
      })
      .catch(() => {
        showError({
          title: t('signupFailed'),
          message: t('signupGenericError'),
        })
      })
      .finally(() => setIsSubmitting(false))
  }

  return (
    <AuthShell
      title={t('createYourAccount')}
      subtitle={
        getPendingInvite()
          ? t('signupSubtitlePendingInvite')
          : t('signupSubtitleDefault')
      }
      footer={<LegalLinks />}
      logoSize={0}
    >
      {hasSocialProviders() && (
        <>
          <SocialAuthButtons variant='continue' />
          <AuthDivider>{t('orSignUpWithEmail')}</AuthDivider>
        </>
      )}

      <Box
        component='form'
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        <AuthTextField
          label={t('nameOptionalLabel')}
          id='displayName'
          name='displayName'
          autoComplete='name'
          placeholder={t('displayNamePlaceholder')}
          value={displayName}
          error={displayNameError}
          onChange={e => {
            setDisplayNameError(null)
            setDisplayName(e.target.value)
          }}
        />

        <AuthTextField
          label={t('email')}
          id='email'
          name='email'
          type='email'
          autoComplete='email'
          placeholder={t('emailPlaceholder')}
          value={email}
          error={emailError}
          onChange={e => {
            setEmailError(null)
            setEmail(e.target.value.trim())
          }}
        />

        <AuthTextField
          label={t('username')}
          id='username'
          name='username'
          autoComplete='username'
          placeholder={t('usernameHint')}
          value={username}
          error={usernameError}
          helper={t('usernameSignInHelper')}
          slotProps={{
            input: { maxLength: 20, autoCapitalize: 'none', spellCheck: false },
          }}
          onChange={e => {
            setUsernameError(null)
            setUsername(e.target.value.trim().toLowerCase())
          }}
        />

        <AuthPasswordField
          id='password'
          name='password'
          autoComplete='new-password'
          label={t('passwordLabel')}
          placeholder={t('signupPasswordPlaceholder')}
          value={password}
          error={passwordError}
          helper={t('signupPasswordHelper')}
          onChange={e => {
            setPasswordError(null)
            setPassword(e.target.value)
          }}
        />

        <AuthSubmitButton loading={isSubmitting} sx={{ mt: 1 }}>
          {t('createAccountButton')}
        </AuthSubmitButton>

        <Typography
          level='body-xs'
          sx={{ textAlign: 'center', color: 'text.secondary' }}
        >
          {t('signupTermsNotice')}
        </Typography>
      </Box>

      <Typography
        level='body-sm'
        sx={{ mt: 3, textAlign: 'center', color: 'text.secondary' }}
      >
        {t('alreadyHaveAccount')}{' '}
        <Link
          component='button'
          type='button'
          level='body-sm'
          fontWeight={600}
          underline='hover'
          onClick={() => Navigate('/login')}
        >
          {t('signIn')}
        </Link>
      </Typography>
    </AuthShell>
  )
}

export default SignupView
