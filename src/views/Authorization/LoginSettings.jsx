import { Preferences } from '@capacitor/preferences'
import AddIcon from '@mui/icons-material/Add'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import WifiIcon from '@mui/icons-material/Wifi'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  Input,
  Typography,
} from '@mui/joy'
import React from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { API_URL } from '../../Config'
import { useResource } from '../../queries/ResourceQueries'
import { apiClient } from '../../utils/ApiClient'
import {
  applyCustomHeaders,
  clearCustomHeadersFor,
  getCustomHeadersFor,
  loadCustomHeaders,
  MAX_CUSTOM_HEADERS,
  saveCustomHeadersFor,
} from '../../utils/CustomHeaders'
import { offlineDB } from '../../utils/OfflineDB'
import { normalizeServerUrl } from '../../utils/ServerUrl'
import { AuthSubmitButton, AuthTextField } from './AuthFields'
import AuthShell from './AuthShell'
import { authButtonSx, authInputSx } from './authStyles'

const CONNECTION_TIMEOUT_MS = 8000

const originOf = url => {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

const headerRowsFor = url =>
  Object.entries(getCustomHeadersFor(url)).map(([name, value]) => ({
    name,
    value,
  }))

const LoginSettings = () => {
  const { t } = useTranslation('auth')
  const Navigate = useNavigate()
  const { refetch: refetchResource } = useResource()
  const [serverURL, setServerURL] = React.useState('')
  const [status, setStatus] = React.useState('idle') // 'idle' | 'testing' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = React.useState('')
  const [customHeaders, setCustomHeaders] = React.useState([])
  // Which server the visible rows belong to. Without this, retyping the URL
  // would save server A's token onto server B.
  const [headersOrigin, setHeadersOrigin] = React.useState(null)

  React.useEffect(() => {
    Preferences.get({ key: 'customServerUrl' }).then(async result => {
      const url = result.value || API_URL
      setServerURL(url)
      // Reflect what is already stored for this server instead of starting
      // blank, so re-opening the screen shows the working configuration.
      await loadCustomHeaders()
      setHeadersOrigin(originOf(url))
      setCustomHeaders(headerRowsFor(url))
    })
  }, [])

  const isValidURL = url => {
    return /^(http|https):\/\/[^ "]+$/.test(url.trim())
  }

  const testConnection = async url => {
    const testURL = `${normalizeServerUrl(url)}/api/v1/resource`
    const controller = new AbortController()
    const timeoutId = setTimeout(
      () => controller.abort(),
      CONNECTION_TIMEOUT_MS,
    )

    try {
      const response = await fetch(testURL, {
        method: 'GET',
        headers: applyCustomHeaders({}, testURL),
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
      // Any HTTP response (even 401/404) means the server is reachable
      if (response.status < 500) {
        return { ok: true }
      }
      if (response.status === 503) {
        return {
          ok: false,
          message: t('server.unavailable503'),
        }
      }
      return {
        ok: false,
        message: t('server.errorStatus', { status: response.status }),
      }
    } catch (err) {
      clearTimeout(timeoutId)

      if (err.name === 'AbortError') {
        return {
          ok: false,
          message: t('server.timeout', {
            seconds: CONNECTION_TIMEOUT_MS / 1000,
          }),
        }
      }

      // Try no-cors to distinguish CORS misconfiguration from server being down
      const noCorsController = new AbortController()
      const noCorsTimeout = setTimeout(() => noCorsController.abort(), 3000)
      try {
        const probeStart = Date.now()
        const probe = await fetch(testURL, {
          method: 'GET',
          mode: 'no-cors',
          signal: noCorsController.signal,
        })
        clearTimeout(noCorsTimeout)
        if (probe.type === 'opaque') {
          // Server responded but CORS headers blocked the real request
          return {
            ok: false,
            message: t('server.corsBlocked'),
          }
        }
        // Opaque is the only expected type for no-cors success; anything else is odd
        void probeStart
      } catch (probeErr) {
        clearTimeout(noCorsTimeout)
        if (probeErr.name !== 'AbortError') {
          // Both normal and no-cors fetch threw immediately → port refused
          const msg = probeErr.message?.toLowerCase() ?? ''
          if (
            msg.includes('getaddrinfo') ||
            msg.includes('name not resolved') ||
            msg.includes('err_name')
          ) {
            return {
              ok: false,
              message: t('server.dnsFailed'),
            }
          }
          return {
            ok: false,
            message: t('server.connectionRefused'),
          }
        }
        // no-cors also timed out → server/host truly unreachable
        return {
          ok: false,
          message: t('server.unreachable'),
        }
      }

      // Fallback (should rarely hit)
      return {
        ok: false,
        message: t('server.unreachable'),
      }
    }
  }

  const handleSave = async e => {
    e.preventDefault()
    const normalizedURL = normalizeServerUrl(serverURL)

    if (normalizedURL === '') {
      await Preferences.set({
        key: 'customServerUrl',
        value: normalizeServerUrl(API_URL),
      })
      Navigate('/login')
      return
    }

    if (!isValidURL(normalizedURL)) {
      setStatus('error')
      setErrorMessage(t('server.invalidUrl'))
      return
    }

    // Store before probing: the probe is only meaningful if it travels with
    // the same headers the app will use.
    const stored = await saveCustomHeadersFor(normalizedURL, customHeaders)
    if (!stored.ok) {
      setStatus('error')
      setErrorMessage(
        t(`server.headers.${stored.errors[0]}`, { max: MAX_CUSTOM_HEADERS }),
      )
      return
    }

    setStatus('testing')
    setErrorMessage('')

    const result = await testConnection(normalizedURL)

    if (!result.ok) {
      setStatus('error')
      setErrorMessage(result.message)
      return
    }

    await Preferences.set({ key: 'customServerUrl', value: normalizedURL })
    setHeadersOrigin(originOf(normalizedURL))
    try {
      await offlineDB.clearAll()
    } catch (e) {
      console.error('Error clearing offline data on server change', e)
    }
    await apiClient.init(true)
    refetchResource()
    setStatus('success')

    setTimeout(() => {
      Navigate('/login')
    }, 1200)
  }

  const handleURLChange = e => {
    setServerURL(e.target.value)

    // Switching to another server swaps in that server's headers (usually
    // none) rather than carrying a token over to a host it was never meant
    // for. An incomplete URL keeps the rows so typing is not interrupted.
    const nextOrigin = originOf(normalizeServerUrl(e.target.value))
    if (nextOrigin && nextOrigin !== headersOrigin) {
      setHeadersOrigin(nextOrigin)
      setCustomHeaders(headerRowsFor(e.target.value))
    }

    if (status !== 'idle') {
      setStatus('idle')
      setErrorMessage('')
    }
  }

  const isTesting = status === 'testing'

  return (
    <AuthShell
      title={t('serverSettings')}
      subtitle={t('server.settingsSubtitle')}
    >
      <Box
        component='form'
        onSubmit={handleSave}
        sx={{ display: 'flex', flexDirection: 'column' }}
      >
        <AuthTextField
          label={t('server.url')}
          id='serverURL'
          name='serverURL'
          inputMode='url'
          autoCapitalize='none'
          autoCorrect='off'
          spellCheck='false'
          placeholder={t('server.urlPlaceholder')}
          autoFocus
          value={serverURL}
          onChange={handleURLChange}
          disabled={isTesting}
          color={
            status === 'success'
              ? 'success'
              : status === 'error'
                ? 'danger'
                : 'neutral'
          }
          endDecorator={
            status === 'success' ? (
              <CheckCircleOutlineIcon color='success' fontSize='small' />
            ) : status === 'error' ? (
              <ErrorOutlineIcon color='error' fontSize='small' />
            ) : null
          }
          helper={t('server.urlHelper')}
        />

        <Box sx={{ mt: 2.5 }}>
          <Typography level='title-sm' sx={{ mb: 0.25 }}>
            {t('server.headers.title')}
          </Typography>
          <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
            {t('server.headers.helper', { max: MAX_CUSTOM_HEADERS })}
          </Typography>

          {customHeaders.map((header, index) => (
            <Box
              key={index}
              sx={{
                display: 'flex',
                gap: 1,
                mt: 1,
                alignItems: 'center',
              }}
            >
              <Input
                size='lg'
                aria-label={t('server.headers.nameLabel')}
                placeholder={t('server.headers.namePlaceholder')}
                autoCapitalize='none'
                autoCorrect='off'
                spellCheck='false'
                value={header.name}
                disabled={isTesting}
                sx={{ ...authInputSx, flex: 1 }}
                onChange={e =>
                  setCustomHeaders(prev =>
                    prev.map((row, i) =>
                      i === index ? { ...row, name: e.target.value } : row,
                    ),
                  )
                }
              />
              <Input
                size='lg'
                aria-label={t('server.headers.valueLabel')}
                placeholder={t('server.headers.valuePlaceholder')}
                autoCapitalize='none'
                autoCorrect='off'
                spellCheck='false'
                type='password'
                value={header.value}
                disabled={isTesting}
                sx={{ ...authInputSx, flex: 1.4 }}
                onChange={e =>
                  setCustomHeaders(prev =>
                    prev.map((row, i) =>
                      i === index ? { ...row, value: e.target.value } : row,
                    ),
                  )
                }
              />
              <IconButton
                size='sm'
                variant='plain'
                color='neutral'
                disabled={isTesting}
                aria-label={t('server.headers.remove')}
                onClick={() =>
                  setCustomHeaders(prev => prev.filter((_, i) => i !== index))
                }
              >
                <DeleteOutlineIcon fontSize='small' />
              </IconButton>
            </Box>
          ))}

          {customHeaders.length < MAX_CUSTOM_HEADERS && (
            <Button
              type='button'
              size='sm'
              variant='soft'
              color='neutral'
              startDecorator={<AddIcon fontSize='small' />}
              disabled={isTesting}
              sx={{ mt: 1.5 }}
              onClick={() =>
                setCustomHeaders(prev => [...prev, { name: '', value: '' }])
              }
            >
              {t('server.headers.add')}
            </Button>
          )}
        </Box>

        {status === 'error' && (
          <Alert
            color='danger'
            variant='soft'
            startDecorator={<ErrorOutlineIcon />}
            sx={{ mt: 2, borderRadius: '12px', alignItems: 'flex-start' }}
          >
            {errorMessage}
          </Alert>
        )}

        {status === 'success' && (
          <Alert
            color='success'
            variant='soft'
            startDecorator={<CheckCircleOutlineIcon />}
            sx={{ mt: 2, borderRadius: '12px' }}
          >
            {t('serverConnected')}
          </Alert>
        )}

        {status === 'testing' && (
          <Alert
            color='neutral'
            variant='soft'
            startDecorator={<WifiIcon />}
            sx={{ mt: 2, borderRadius: '12px' }}
          >
            {t('server.testingConnection')}
          </Alert>
        )}

        <AuthSubmitButton
          loading={isTesting}
          disabled={status === 'success'}
          startDecorator={isTesting ? <CircularProgress size='sm' /> : null}
          sx={{ mt: 3 }}
        >
          {isTesting
            ? t('server.testingConnectionButton')
            : t('server.saveAndConnect')}
        </AuthSubmitButton>

        <Button
          type='button'
          fullWidth
          size='lg'
          variant='plain'
          color='neutral'
          disabled={isTesting}
          sx={{ ...authButtonSx, mt: 1 }}
          onClick={async () => {
            await Preferences.set({
              key: 'customServerUrl',
              value: normalizeServerUrl(API_URL),
            })
            await clearCustomHeadersFor(serverURL)
            setCustomHeaders([])
            await apiClient.init(true)
            refetchResource()
            Navigate('/login')
          }}
        >
          {t('server.resetToDefault')}
        </Button>
      </Box>

      <Typography
        level='body-xs'
        sx={{ mt: 2.5, textAlign: 'center', color: 'text.secondary' }}
      >
        {t('serverChangeWarning')}
      </Typography>
    </AuthShell>
  )
}

export default LoginSettings
