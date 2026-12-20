import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useImportWorkspace } from '../../hooks/useImportWorkspace'
import { useResponsiveModal } from '../../hooks/useResponsiveModal'
import BulkTaskImport from './BulkTaskImport'

// Keep the importer mounted while destination queries change: switching a
// project must never discard names, assignment choices, or partial results.
export default function BulkTaskImportModal({ onClose }) {
  const { t } = useTranslation('chores')
  const { ResponsiveModal } = useResponsiveModal()
  const workspace = useImportWorkspace()
  const { failed, loading, retry } = workspace
  const [busy, setBusy] = useState(false)
  const [footerContainer, setFooterContainer] = useState(null)
  const handleClose = () => {
    if (!busy) onClose()
  }

  return (
    <ResponsiveModal
      open
      onClose={handleClose}
      size='lg'
      fullWidth
      mobilePresentation='fullscreen'
      title={t('bulkImport.title')}
      closeOnBackdrop={!busy}
      closeOnEscape={!busy}
      showCloseButton={!busy}
      footer={
        !loading && !failed ? <Box ref={setFooterContainer} /> : undefined
      }
    >
      {loading ? (
        <Stack
          spacing={2}
          aria-label={t('templateLibrary.loading')}
          role='status'
        >
          <Typography level='body-sm'>
            {t('templateLibrary.loading')}
          </Typography>
          {[0, 1, 2].map(index => (
            <Skeleton
              key={index}
              variant='rectangular'
              height={100}
              sx={{ borderRadius: 'md' }}
            />
          ))}
        </Stack>
      ) : failed ? (
        <Alert
          color='danger'
          endDecorator={
            <Button color='danger' variant='plain' onClick={retry}>
              {t('templateLibrary.tryAgain')}
            </Button>
          }
        >
          {t('bulkImport.loadFailed')}
        </Alert>
      ) : (
        <BulkTaskImport
          footerContainer={footerContainer}
          onBusyChange={setBusy}
          onClose={handleClose}
          workspace={workspace}
        />
      )}
    </ResponsiveModal>
  )
}

BulkTaskImportModal.propTypes = {
  onClose: PropTypes.func.isRequired,
}
