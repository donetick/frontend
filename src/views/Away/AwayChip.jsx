import { Chip } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { useAwayPeriods } from '../../queries/AwayQueries'

/** Beside the name of someone who is away right now, and otherwise nothing. */
const AwayChip = ({ sx, userId }) => {
  const { t } = useTranslation('common')
  const { awayNow } = useAwayPeriods()
  if (!awayNow(userId)) return null
  return (
    <Chip
      color='neutral'
      size='sm'
      variant='soft'
      sx={{ flexShrink: 0, ...sx }}
    >
      {t('away.title')}
    </Chip>
  )
}

export default AwayChip
