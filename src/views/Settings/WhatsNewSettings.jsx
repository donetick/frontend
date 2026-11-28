import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { OpenInNew, Refresh } from '@mui/icons-material'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/joy'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import {
  fetchChangelog,
  getChangelogHomeUrl,
  getVersionState,
  markWhatsNewSeen,
} from '../../service/WhatsNewService'
import WhatsNewContent from '../components/WhatsNewContent'
import SettingsLayout from './SettingsLayout'

const openUrl = async url => {
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url })
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

const WhatsNewSettings = () => {
  const { t } = useTranslation('settings')
  const {
    data: releases = [],
    isError,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['changelog', 'settings'],
    queryFn: async () => {
      const versionState = await getVersionState()
      const changelog = await fetchChangelog({
        toVersion: versionState.currentVersion,
      })
      await markWhatsNewSeen(versionState.currentVersion)
      return changelog.releases
    },
    staleTime: 5 * 60 * 1000,
  })

  return (
    <SettingsLayout title={t('overview.sections.whats-new.title')}>
      <Box sx={{ maxWidth: 720, pb: 4 }}>
        <Typography level='body-md' textColor='text.secondary' sx={{ mb: 3 }}>
          {t('whatsNew.description')}
        </Typography>

        {isLoading && (
          <Stack
            role='status'
            direction='row'
            spacing={1.5}
            alignItems='center'
          >
            <CircularProgress size='sm' />
            <Typography level='body-sm'>{t('common.loading')}</Typography>
          </Stack>
        )}

        {!isLoading && isError && (
          <Alert color='warning' variant='soft'>
            <Box sx={{ flex: 1 }}>
              <Typography level='title-sm'>
                {t('whatsNew.loadFailed')}
              </Typography>
              <Typography level='body-sm'>
                {t('whatsNew.loadFailedDescription')}
              </Typography>
            </Box>
            <Button
              size='sm'
              variant='outlined'
              color='warning'
              startDecorator={<Refresh />}
              onClick={() => refetch()}
            >
              {t('common.refresh')}
            </Button>
          </Alert>
        )}

        {!isLoading && !isError && releases.length === 0 && (
          <Typography level='body-sm' textColor='text.secondary'>
            {t('whatsNew.empty')}
          </Typography>
        )}

        {!isLoading && !isError && releases.length > 0 && (
          <WhatsNewContent releases={releases} />
        )}

        <Button
          variant='outlined'
          color='neutral'
          endDecorator={<OpenInNew />}
          onClick={() => openUrl(getChangelogHomeUrl())}
          sx={{ mt: 3 }}
        >
          {t('whatsNew.viewFull')}
        </Button>
      </Box>
    </SettingsLayout>
  )
}

export default WhatsNewSettings
