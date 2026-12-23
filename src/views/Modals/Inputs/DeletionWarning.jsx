import { Box, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

const DeletionWarning = () => {
  const { t } = useTranslation('settings')

  return (
    <>
      <Typography level='body-md' mb={2}>
        <strong>{t('deletion.warningLead')}</strong>{' '}
        {t('deletion.warningIntro')}
      </Typography>

      <Box mb={3}>
        {[
          'removesProfile',
          'removesChores',
          'removesTokens',
          'removesStorage',
          'removesPoints',
          'removesCircles',
        ].map(key => (
          <Typography key={key} level='body-sm' mb={1}>
            • {t(`deletion.${key}`)}
          </Typography>
        ))}
      </Box>
    </>
  )
}

export default DeletionWarning
