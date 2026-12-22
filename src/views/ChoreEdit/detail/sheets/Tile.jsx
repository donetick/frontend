import { Box } from '@mui/joy'

/** A small square in an example. `marked` is for the one that matters. */
const Tile = ({ children, marked = false }) => (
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
      justifyContent: 'center',
      lineHeight: 1.25,
      minHeight: 65,
      py: 0.75,
      width: 56,
      ...(marked && {
        boxShadow: 'inset 0 0 0 1.5px var(--joy-palette-primary-500)',
      }),
    }}
  >
    {children}
  </Box>
)

export default Tile
