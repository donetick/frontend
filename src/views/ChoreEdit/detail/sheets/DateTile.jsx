import { Box } from '@mui/joy'
import moment from 'moment'

import { useLocalization } from '../../../../contexts/LocalizationContext'
import Tile from './Tile'

/** A day as a small calendar page. `marked` is for the one that matters. */
const DateTile = ({ date, marked = false }) => {
  const { language } = useLocalization()
  const part = options =>
    new Intl.DateTimeFormat(language, options).format(date.toDate())
  // Without a year, a date reads as the next one there is.
  const isFar = date.diff(moment(), 'months') >= 11
  return (
    <Tile marked={marked}>
      <span>{part(isFar ? { year: 'numeric' } : { weekday: 'short' })}</span>
      <Box
        component='span'
        sx={{ color: 'text.primary', fontSize: 'lg', fontWeight: 'lg' }}
      >
        {date.date()}
      </Box>
      <span>{part({ month: 'short' })}</span>
    </Tile>
  )
}

export default DateTile
