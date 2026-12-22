import { Box, Typography } from '@mui/joy'

/**
 * One line in the side panel: something to look at, or with `onClick`
 * something to open or filter by. `selected` marks a row as a filter that can
 * be on or off. `footer` runs under both the text and `trailing`, so it is as
 * wide in every row. The compact counterpart of the task page's DetailRow.
 */
const PanelRow = ({
  children,
  footer,
  leading,
  onClick,
  primary,
  secondary,
  selected,
  trailing,
}) => (
  <Box component='li' sx={{ listStyle: 'none' }}>
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      aria-pressed={onClick ? selected : undefined}
      onClick={onClick}
      sx={{
        // Next to several lines, the icon belongs with the first.
        alignItems: children ? 'flex-start' : 'center',
        bgcolor: selected ? 'primary.softBg' : 'transparent',
        border: 0,
        borderRadius: 'md',
        color: 'inherit',
        display: 'flex',
        font: 'inherit',
        gap: 1.25,
        ...(footer && { flexWrap: 'wrap', rowGap: 0.25 }),
        minHeight: 44,
        mx: -1,
        px: 1,
        py: 0.5,
        textAlign: 'start',
        width: 'calc(100% + 16px)',
        // Red and grey are too faint on the selected color.
        ...(selected && { '&& p': { color: 'text.primary' } }),
        ...(onClick && {
          cursor: 'pointer',
          '&:hover': {
            bgcolor: selected ? 'primary.softHoverBg' : 'background.level1',
          },
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.500',
            outlineOffset: -2,
          },
        }),
      }}
    >
      {leading && (
        <Box
          aria-hidden
          sx={{
            color: 'text.secondary',
            display: 'flex',
            flexShrink: 0,
            justifyContent: 'center',
            mt: children ? 0.75 : 0,
            width: 28,
            '& > svg': { fontSize: 20 },
          }}
        >
          {leading}
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          level='body-sm'
          noWrap
          sx={{ color: 'text.primary', fontWeight: 'md' }}
        >
          {primary}
        </Typography>
        {secondary && (
          <Typography level='body-xs' noWrap sx={{ color: 'text.secondary' }}>
            {secondary}
          </Typography>
        )}
        {children}
      </Box>
      {trailing}
      {footer && (
        // Starts where the text does, past the icon.
        <Box
          sx={{
            flexBasis: leading ? 'calc(100% - 38px)' : '100%',
            marginInlineStart: leading ? '38px' : 0,
          }}
        >
          {footer}
        </Box>
      )}
    </Box>
  </Box>
)

/** How many tasks a row stands for. Red only when they are late. */
export const PanelCount = ({ children, color }) => (
  <Typography
    level='body-sm'
    sx={{
      color: color ? `${color}.softColor` : 'text.secondary',
      flexShrink: 0,
      fontVariantNumeric: 'tabular-nums',
      fontWeight: color ? 'lg' : 'normal',
    }}
  >
    {children}
  </Typography>
)

export default PanelRow
