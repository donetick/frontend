import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined'
import { Box, Button, Typography } from '@mui/joy'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  captureDeletionToken,
  clearDeletionToken,
  getDeletionToken,
} from '../../utils/AccountDeletionLink'
import { withBasePath } from '../../utils/BasePath'
import { ConfirmAccountDeletion } from '../../utils/Fetcher'
import { signOutDeletedAccount } from '../../utils/SignOutDeletedAccount'
import DeletionWarning from '../Modals/Inputs/DeletionWarning'
import { AuthSubmitButton, AuthTextField, LegalLinks } from './AuthFields'
import AuthShell from './AuthShell'
import { authButtonSx } from './authStyles'

// Sent verbatim to the server, so it stays English in every locale.
const CONFIRMATION_WORD = 'DELETE'

const isSignedIn = () => Boolean(localStorage.getItem('token'))

// A full page load, like the app's own logout: the session may have ended
// while this page was open, and only a reload drops what is left in memory.
const leaveTo = path => {
  window.location.href = withBasePath(path)
}

/**
 * Where an emailed deletion link lands. It may open in a browser that is
 * signed out, or signed in to another account. Nothing is deleted until the
 * user types the confirmation word and submits.
 */
const DeleteAccountView = () => {
  const { t } = useTranslation('auth')
  const [status, setStatus] = useState(() =>
    getDeletionToken() ? 'ready' : 'missing',
  )
  const [confirmation, setConfirmation] = useState('')
  const [circles, setCircles] = useState('')
  const [error, setError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(false)

  // Pasting a newer link into this tab only changes the hash, so nothing
  // reloads and main.jsx does not get to read it.
  useEffect(() => {
    const handleHashChange = () => {
      if (!captureDeletionToken()) return
      setConfirmation('')
      setError(null)
      setStatus('ready')
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  const finish = nextStatus => {
    clearDeletionToken()
    setStatus(nextStatus)
  }

  const handleSubmit = async e => {
    e.preventDefault()
    if (isSubmitting || confirmation.trim() !== CONFIRMATION_WORD) return

    setIsSubmitting(true)
    setError(null)
    try {
      const response = await ConfirmAccountDeletion(
        getDeletionToken(),
        CONFIRMATION_WORD,
      )
      const data = await response.json().catch(() => null)

      // A server without this endpoint can answer with the app's HTML and a
      // 200, so the body has to confirm the deletion too.
      if (response.ok && data?.success) {
        finish('deleted')
        setIsCheckingSession(true)
        await signOutDeletedAccount()
        setIsCheckingSession(false)
      } else if (response.status === 400) {
        finish('invalid')
      } else if (response.status === 409) {
        setCircles(
          data?.circlesLeft?.map(circle => circle.circleName).join(', ') ?? '',
        )
        finish('transfer')
      } else if (response.status === 500) {
        finish('failed')
      } else if (response.status === 429) {
        setError(t('accountDeletion.rateLimited'))
      } else {
        setError(t('accountDeletion.tryAgain'))
      }
    } catch {
      setError(t('accountDeletion.unreachable'))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (status === 'deleted') {
    return (
      <AuthShell
        title={t('accountDeletion.deletedTitle')}
        footer={<LegalLinks />}
        showLogo
      >
        <Box
          sx={{
            alignItems: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <CheckCircleOutlined
            sx={{ color: 'success.plainColor', fontSize: 40 }}
          />
          <Typography level='body-sm' role='status' textAlign='center'>
            {t('accountDeletion.deletedMessage')}
          </Typography>
          <Button
            fullWidth
            size='lg'
            loading={isCheckingSession}
            sx={authButtonSx}
            onClick={() => leaveTo(isSignedIn() ? '/' : '/login')}
          >
            {t('accountDeletion.continue')}
          </Button>
        </Box>
      </AuthShell>
    )
  }

  if (status !== 'ready') {
    const { message, title } = {
      failed: {
        message: t('accountDeletion.failedMessage'),
        title: t('accountDeletion.failedTitle'),
      },
      invalid: {
        message: t('accountDeletion.invalidMessage'),
        title: t('linkInvalid'),
      },
      missing: {
        message: t('accountDeletion.missingMessage'),
        title: t('linkInvalid'),
      },
      transfer: {
        message: circles
          ? t('accountDeletion.transferMessage', { circles })
          : t('accountDeletion.transferMessageGeneric'),
        title: t('accountDeletion.transferTitle'),
      },
    }[status]

    return (
      <AuthShell title={title} footer={<LegalLinks />} showLogo>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography level='body-sm' role='alert' textAlign='center'>
            {message}
          </Typography>
          <Typography level='body-sm' textAlign='center'>
            {t('accountDeletion.newLinkHelp')}
          </Typography>
          <Button
            fullWidth
            size='lg'
            sx={authButtonSx}
            onClick={() =>
              leaveTo(isSignedIn() ? '/settings/account' : '/login')
            }
          >
            {isSignedIn()
              ? t('accountDeletion.openSettings')
              : t('backToSignIn')}
          </Button>
        </Box>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={t('accountDeletion.title')}
      subtitle={t('accountDeletion.subtitle')}
      footer={<LegalLinks />}
      showLogo
    >
      <DeletionWarning />
      <Box
        component='form'
        onSubmit={handleSubmit}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        <AuthTextField
          label={t('settings:deletion.typeToConfirm', {
            word: CONFIRMATION_WORD,
          })}
          id='confirmation'
          name='confirmation'
          autoComplete='off'
          disabled={isSubmitting}
          placeholder={CONFIRMATION_WORD}
          slotProps={{
            input: {
              autoCapitalize: 'characters',
              autoCorrect: 'off',
              spellCheck: false,
            },
          }}
          value={confirmation}
          onChange={e => setConfirmation(e.target.value)}
        />

        {error && (
          <Typography level='body-sm' color='danger' role='alert'>
            {error}
          </Typography>
        )}

        <AuthSubmitButton
          color='danger'
          disabled={confirmation.trim() !== CONFIRMATION_WORD}
          loading={isSubmitting}
        >
          {t('accountDeletion.confirm')}
        </AuthSubmitButton>

        <Button
          type='button'
          fullWidth
          size='lg'
          variant='plain'
          color='neutral'
          disabled={isSubmitting}
          sx={authButtonSx}
          onClick={() => leaveTo(isSignedIn() ? '/' : '/login')}
        >
          {t('accountDeletion.keep')}
        </Button>
      </Box>
    </AuthShell>
  )
}

export default DeleteAccountView
