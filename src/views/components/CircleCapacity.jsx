import { Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import { usePaywall } from '../../contexts/PaywallContext'
import { useCircleLimits } from '../../hooks/useCircleLimits'
import { useCircleMembers } from '../../queries/UserQueries'

const CircleCapacity = () => {
  const { t } = useTranslation('settings')
  const limits = useCircleLimits()
  const { isPlanKnown, isPlus } = usePaywall()
  const { data } = useCircleMembers()
  if (!limits || !data?.res?.length || !isPlanKnown) return null
  const used = data.res.length
  const limit = isPlus ? limits.plus : limits.free
  return (
    <Typography level='body-sm' sx={{ my: 1 }} role='status'>
      {t('circleSettings.capacity', { used, limit })}{' '}
      {used >= limit &&
        t(isPlus ? 'circleSettings.plusFull' : 'circleSettings.freeFull', {
          plus: limits.plus,
        })}
    </Typography>
  )
}
export default CircleCapacity
