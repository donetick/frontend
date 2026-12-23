import MarkEmailReadOutlined from '@mui/icons-material/MarkEmailReadOutlined'
import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import ModalActions from '../../../components/common/ModalActions'
import { useResponsiveModal } from '../../../hooks/useResponsiveModal'
import { RequestAccountDeletion } from '../../../utils/Fetcher'
import DeletionWarning from './DeletionWarning'

/**
 * Account deletion for Google, Apple and SSO accounts. They have no password
 * to confirm with, so the server emails them a link instead.
 */
const EmailDeletionModal = ({
  isOpen,
  onClose,
  onPasswordRequired,
  userProfile,
}) => {
  const { t } = useTranslation('settings')
  const { ResponsiveModal } = useResponsiveModal()
  const [isSent, setIsSent] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [message, setMessage] = useState(null)

  const handleClose = () => {
    setIsSent(false)
    setMessage(null)
    onClose(false)
  }

  const showError = (key, values) =>
    setMessage({ color: 'danger', text: t(`deletion.${key}`, values) })

  const sendLink = async () => {
    setIsSending(true)
    setMessage(null)
    try {
      const response = await RequestAccountDeletion()
      // Older servers can answer unknown endpoints with the app's HTML and a
      // 200, so only a JSON body proves that an email was sent.
      const data = await response.json().catch(() => null)

      if (response.status === 404 || (response.ok && !data)) {
        showError('linkUnsupported')
      } else if (response.ok) {
        if (isSent) {
          setMessage({ color: 'success', text: t('deletion.linkResent') })
        }
        setIsSent(true)
      } else if (response.status === 403) {
        onPasswordRequired()
      } else if (response.status === 400) {
        showError('linkNoEmail')
      } else if (response.status === 409) {
        const circles = data?.circlesLeft?.map(circle => circle.circleName)
        if (circles?.length) {
          showError('linkNeedsOwner', { circles: circles.join(', ') })
        } else {
          showError('linkNeedsOwnerGeneric')
        }
      } else if (response.status === 429 && data?.error) {
        // A link went out within the last minute, so it is already on its way.
        setIsSent(true)
        setMessage({ color: 'neutral', text: t('deletion.linkCooldown') })
      } else if (response.status === 429) {
        showError('linkRateLimited')
      } else {
        showError('linkFailed')
      }
    } catch {
      showError('linkFailed')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <ResponsiveModal
      open={isOpen}
      onClose={handleClose}
      size='lg'
      title={t(isSent ? 'deletion.linkSentTitle' : 'deletion.linkTitle')}
      closeOnBackdrop={false}
      footer={
        isSent ? (
          <ModalActions
            stackOnMobile
            secondary={{
              label: t('deletion.linkResend'),
              loading: isSending,
              onClick: sendLink,
            }}
            primary={{ label: t('deletion.linkDone'), onClick: handleClose }}
          />
        ) : (
          <ModalActions
            stackOnMobile
            secondary={{
              label: t('accountSettings.cancel'),
              onClick: handleClose,
            }}
            primary={{
              color: 'danger',
              label: t('deletion.linkSend'),
              loading: isSending,
              onClick: sendLink,
            }}
          />
        )
      }
    >
      {isSent ? (
        <Box role='status'>
          <MarkEmailReadOutlined
            sx={{ color: 'primary.plainColor', fontSize: 40, mb: 1 }}
          />
          <Typography level='body-md' mb={1} sx={{ overflowWrap: 'anywhere' }}>
            {t('deletion.linkSent', { email: userProfile?.email })}
          </Typography>
          <Typography level='body-sm' mb={2}>
            {t('deletion.linkSentHelp')}
          </Typography>
        </Box>
      ) : (
        <>
          <DeletionWarning />
          <Typography level='body-md' mb={2} sx={{ overflowWrap: 'anywhere' }}>
            {userProfile?.email
              ? t('deletion.linkIntro', { email: userProfile.email })
              : t('deletion.linkIntroNoAddress')}
          </Typography>
        </>
      )}

      {message && (
        <Typography
          level='body-sm'
          color={message.color}
          role={message.color === 'danger' ? 'alert' : 'status'}
          mb={2}
        >
          {message.text}
        </Typography>
      )}
    </ResponsiveModal>
  )
}

EmailDeletionModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onPasswordRequired: PropTypes.func.isRequired,
  userProfile: PropTypes.shape({ email: PropTypes.string }),
}

export default EmailDeletionModal
