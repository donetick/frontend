import { Box } from '@mui/joy'
import moment from 'moment'

import { useLocalization } from '../../../../contexts/LocalizationContext'

/** A day as a small calendar page. `marked` is for the one that matters. */
const DateTile = ({ date, marked = false }) => {
  const { language } = useLocalization()
  const part = options =>
    new Intl.DateTimeFormat(language, options).format(date.toDate())
  // Without a year, a date reads as the next one there is.
  const isFar = date.diff(moment(), 'months') >= 11
  return (
    <Box
      component='span'
      sx={{
        alignItems: 'center',
        bgcolor: 'neutral.softBg',
        borderRadius: 'md',
        color: 'text.secondary',
        display: 'inline-flex',
        flexDirection: 'column',
        flexShrink: 0,
        fontSize: 'xs',
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.25,
        py: 0.75,
        width: 56,
        ...(marked && {
          boxShadow: 'inset 0 0 0 1.5px var(--joy-palette-primary-500)',
        }),
      }}
    >
      <span>{part(isFar ? { year: 'numeric' } : { weekday: 'short' })}</span>
      <Box
        component='span'
        sx={{ color: 'text.primary', fontSize: 'lg', fontWeight: 'lg' }}
      >
        {date.date()}
      </Box>
      <span>{part({ month: 'short' })}</span>
    </Box>
  )
}

export default DateTile
