import { ChevronRight } from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'

/**
 * One fact about a task: an icon, the fact, and an optional quieter line.
 * Passing onClick turns the row into a button and adds the chevron that says
 * so; rows without one are plain text. `muted` is for a fact that is not set.
 */
const DetailRow = ({
  actionLabel,
  color,
  icon,
  muted = false,
  onClick,
  primary,
  secondary,
}) => (
  <Box component='li' sx={{ listStyle: 'none' }}>
    <Box
      component={onClick ? 'button' : 'div'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      title={onClick ? actionLabel : undefined}
      sx={{
        alignItems: 'center',
        bgcolor: 'transparent',
        border: 0,
        borderRadius: 'md',
        color: 'inherit',
        display: 'flex',
        font: 'inherit',
        gap: 1.5,
        minHeight: 52,
        mx: -1,
        px: 1,
        py: 0.75,
        textAlign: 'start',
        width: 'calc(100% + 16px)',
        ...(onClick && {
          cursor: 'pointer',
          '&:hover': { bgcolor: 'background.level1' },
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.500',
          },
        }),
      }}
    >
      <Box
        aria-hidden
        sx={{
          color: color ? `${color}.softColor` : 'text.secondary',
          display: 'flex',
          flexShrink: 0,
          justifyContent: 'center',
          width: 28,
          '& svg': { fontSize: 22 },
        }}
      >
        {icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          level='body-md'
          sx={{
            color: color
              ? `${color}.softColor`
              : muted
                ? 'text.secondary'
                : 'text.primary',
            fontWeight: muted ? 'normal' : 'md',
            overflowWrap: 'anywhere',
          }}
        >
          {primary}
        </Typography>
        {secondary && (
          <Typography
            component='div'
            level='body-sm'
            sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}
          >
            {secondary}
          </Typography>
        )}
      </Box>
      {onClick && (
        <ChevronRight
          aria-hidden
          sx={{
            color: 'text.tertiary',
            flexShrink: 0,
            fontSize: 20,
            '[dir="rtl"] &': { transform: 'scaleX(-1)' },
          }}
        />
      )}
    </Box>
  </Box>
)

export default DetailRow
