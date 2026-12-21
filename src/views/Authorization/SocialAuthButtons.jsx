import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { Device } from '@capacitor/device'
import { SocialLogin } from '@capgo/capacitor-social-login'
import AppleIcon from '@mui/icons-material/Apple'
import GoogleIcon from '@mui/icons-material/Google'
import { Box } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { LoginSocialGoogle } from 'reactjs-social-login'

import { GOOGLE_CLIENT_ID, REDIRECT_URL } from '../../Config'
import { useResource } from '../../queries/ResourceQueries'
import { useNotification } from '../../service/NotificationProvider'
import { apiClient } from '../../utils/ApiClient'
import { SessionStorageError, startSession } from '../../utils/AuthSession'
import { absoluteAppUrl } from '../../utils/BasePath'
import { pathAfterLogin, pathAfterProviderAuth } from '../../utils/PostAuth'
import statusBarManager from '../../utils/StatusBarManager'
import { SocialButton } from './AuthFields'
import MFAVerificationModal from './MFAVerificationModal'

const isSelfHostedBuild = import.meta.env.VITE_IS_SELF_HOSTED === 'true'

/** Whether this build offers Google/Apple at all (cloud builds only). */
export const hasSocialProviders = () => !isSelfHostedBuild

// Unpadded base64url (RFC 4648 §5), as required by RFC 7636 for PKCE
const toBase64Url = bytes =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const generateRandomString = entropyLen => {
  const data = new Uint8Array(entropyLen)
  crypto.getRandomValues(data)
  return toBase64Url(data)
}

const getAccessToken = data => {
  if (data['access_token']) {
    return data['access_token']
  } else if (data['accessToken']) {
    return data['accessToken']['token']
  } else if (data['response'] && data['response']['id_token']) {
    return data['response']['id_token']
  } else if (data['id_token']) {
    return data['id_token']
  }
}

/**
 * Google, Apple and the instance's own OIDC provider. These create the account
 * on first use, so the same buttons serve sign-in and sign-up: a first-time
 * account is routed through the post-signup steps, a returning one goes home.
 *
 * `variant='continue'` labels the buttons "Continue with Google" for screens
 * where they are the primary choice; `short` is just the provider name, for
 * under an "or continue with" divider.
 */
const SocialAuthButtons = ({ includeOidc = true, variant = 'short' }) => {
  const { t } = useTranslation('auth')
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { showError } = useNotification()
  const { data: resource } = useResource()
  const [isAppleSignInSupported, setIsAppleSignInSupported] = useState(false)
  const [mfaSessionToken, setMfaSessionToken] = useState('')

  useEffect(() => {
    const initializeSocialLogin = async () => {
      await SocialLogin.initialize({
        google: {
          webClientId: import.meta.env.VITE_APP_GOOGLE_CLIENT_ID,
          iOSClientId: import.meta.env.VITE_APP_IOS_CLIENT_ID,
          mode: 'online', // replaces grantOfflineAccess
        },
      })

      // Check if Apple Sign In is supported (iOS 13+)
      if (Capacitor.isNativePlatform()) {
        try {
          const deviceInfo = await Device.getInfo()
          if (deviceInfo.platform === 'ios') {
            const majorVersion = parseInt(deviceInfo.osVersion.split('.')[0])
            setIsAppleSignInSupported(majorVersion >= 13)
          }
        } catch {
          console.log(
            'Could not determine device info for Apple Sign In support',
          )
        }
      }
    }
    initializeSocialLogin()
  }, [])

  const label = provider =>
    variant === 'continue' ? t('continueWithProvider', { provider }) : provider

  const loggedWithProvider = async (provider, data) => {
    const providerName = provider === 'apple' ? 'Apple' : 'Google'
    try {
      const response = await apiClient.post(
        `/auth/${provider}/callback`,
        JSON.stringify({
          provider: provider,
          token: getAccessToken(data),
          data: data,
        }),
        {
          headers: {
            'Content-Type': 'application/json',
          },
        },
      )

      if (!response.ok) {
        showError({
          title: t('providerLoginFailed', { provider: providerName }),
          message: t('providerLoginFailedMsg', { provider: providerName }),
        })
        return
      }

      const responseData = await response.json()

      // MFA is only ever enabled on an existing account.
      if (responseData.mfaRequired) {
        setMfaSessionToken(responseData.sessionToken)
        return
      }

      const token = responseData.token || responseData.access_token
      if (!token) return

      await startSession({
        accessToken: token,
        accessTokenExpiry:
          responseData.expire || responseData.access_token_expiry,
        refreshToken: responseData.refresh_token,
        refreshTokenExpiry: responseData.refresh_token_expiry,
      })

      const nextPath = await pathAfterProviderAuth(provider)
      await queryClient.invalidateQueries({ queryKey: ['userProfile'] })
      navigate(nextPath, { replace: true })
    } catch (error) {
      showError({
        title: t('providerLoginError', { provider: providerName }),
        message:
          error instanceof SessionStorageError
            ? error.message
            : t('networkError'),
      })
    }
  }

  const loginWithGoogleNative = async () => {
    try {
      const user = await SocialLogin.login({
        provider: 'google',
        options: { scopes: ['profile', 'email', 'openid'] },
      })
      await loggedWithProvider('google', user.result)
    } catch (error) {
      console.error('Google login error:', error)
      showError({
        title: t('googleLoginFailed'),
        message: `${t('providerLoginFailedMsg', { provider: 'Google' })}${
          error?.message ? `: ${error.message}` : ''
        }`,
      })
    } finally {
      // Google's flow goes through a full-screen native sheet on iOS, which
      // can leave the WebView laid out under the status bar once dismissed —
      // same as SFSafariViewController.
      void statusBarManager.restoreAfterNativeOverlayDismissal()
    }
  }

  const loginWithApple = () => {
    SocialLogin.login({
      provider: 'apple',
      options: {
        scopes: ['email', 'name'],
        state: 'random_string',
      },
    })
      .then(user => loggedWithProvider('apple', user))
      .catch(error => {
        console.error('Apple login error:', error)
        showError({
          title: t('appleLoginFailed'),
          message: t('providerLoginFailedMsg', { provider: 'Apple' }),
        })
      })
      .finally(() => {
        void statusBarManager.restoreAfterNativeOverlayDismissal()
      })
  }

  const handleOidcLogin = async () => {
    const authorizeUrl = resource?.identity_provider?.auth_url
    const state = generateRandomString(16)
    localStorage.setItem('authState', state)

    const scopes = resource?.identity_provider?.scopes ?? [
      'openid',
      'profile',
      'email',
    ]

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: resource?.identity_provider?.client_id,
      scope: scopes.join(' '),
      state: state,
    })

    if (resource?.identity_provider?.pkce) {
      const verifier = generateRandomString(32)
      localStorage.setItem('authVerifier', verifier)

      const challengeDigest = new Uint8Array(
        await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(verifier),
        ),
      )
      params.set('code_challenge', toBase64Url(challengeDigest))
      params.set('code_challenge_method', 'S256')
    } else {
      localStorage.removeItem('authVerifier')
    }

    if (Capacitor.isNativePlatform()) {
      // The callback comes back through the donetick:// deep link and is
      // finished by the Authenticating view.
      params.set('redirect_uri', 'donetick://auth/oauth2')
      try {
        await Browser.open({ url: `${authorizeUrl}?${params.toString()}` })
      } catch (error) {
        console.error('Failed to open OAuth browser:', error)
        showError({
          title: t('oauthError'),
          message: t('oauthBrowserFailed'),
        })
      }
    } else {
      params.set('redirect_uri', absoluteAppUrl('/auth/oauth2'))
      window.location.href = `${authorizeUrl}?${params.toString()}`
    }
  }

  const handleMFASuccess = async data => {
    await startSession({
      accessToken: data.token,
      accessTokenExpiry: data.expire,
      refreshToken: data.refresh_token,
      refreshTokenExpiry: data.refresh_token_expiry,
    })
    setMfaSessionToken('')
    queryClient.invalidateQueries({ queryKey: ['userProfile'] })
    navigate(pathAfterLogin())
  }

  const showSocial = hasSocialProviders()
  const isNative = Capacitor.isNativePlatform()

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {showSocial && isNative && isAppleSignInSupported && (
        <SocialButton icon={<AppleIcon />} onClick={loginWithApple}>
          {label('Apple')}
        </SocialButton>
      )}

      {showSocial && isNative && (
        <SocialButton icon={<GoogleIcon />} onClick={loginWithGoogleNative}>
          {label('Google')}
        </SocialButton>
      )}

      {showSocial && !isNative && (
        <LoginSocialGoogle
          client_id={GOOGLE_CLIENT_ID}
          redirect_uri={REDIRECT_URL}
          scope='openid profile email'
          discoveryDocs='claims_supported'
          access_type='online'
          isOnlyGetToken={true}
          onResolve={({ data, provider }) => {
            loggedWithProvider(provider, data)
          }}
          onReject={() => {
            showError({
              title: t('googleLoginFailed'),
              message: t('providerLoginFailedMsg', { provider: 'Google' }),
            })
          }}
        >
          <SocialButton icon={<GoogleIcon />}>{label('Google')}</SocialButton>
        </LoginSocialGoogle>
      )}

      {includeOidc && resource?.identity_provider?.client_id && (
        <SocialButton onClick={handleOidcLogin}>
          {label(resource?.identity_provider?.name)}
        </SocialButton>
      )}

      <MFAVerificationModal
        open={Boolean(mfaSessionToken)}
        onClose={() => setMfaSessionToken('')}
        sessionToken={mfaSessionToken}
        onSuccess={handleMFASuccess}
        onError={errorMessage =>
          showError({ title: t('mfaFailed'), message: errorMessage })
        }
      />
    </Box>
  )
}

export default SocialAuthButtons
