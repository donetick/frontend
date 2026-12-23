import { CheckCircleOutline } from '@mui/icons-material'
import { Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

export default function ImportSuccess({ count, destination, queued }) {
  const { t } = useTranslation('chores')
  const outcome = queued ? 'queued' : 'success'
  return (
    <Stack
      spacing={2}
      role='status'
      sx={{ py: 4, textAlign: 'center', alignItems: 'center' }}
    >
      <CheckCircleOutline color='success' sx={{ fontSize: 56 }} />
      <Typography level='h3'>{t(`templateLibrary.${outcome}Title`)}</Typography>
      <Typography>{t(`templateLibrary.${outcome}Body`, { count })}</Typography>
      {destination && (
        <Typography level='body-sm' textColor='text.tertiary'>
          {destination}
        </Typography>
      )}
    </Stack>
  )
}

ImportSuccess.propTypes = {
  count: PropTypes.number.isRequired,
  destination: PropTypes.string,
  queued: PropTypes.bool,
}
