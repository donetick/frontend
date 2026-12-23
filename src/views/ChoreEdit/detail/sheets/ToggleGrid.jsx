import { Box } from '@mui/joy'

const SIZE = 38

/**
 * Short choices in even columns, drawn like the days in the calendar. `soft`
 * gives each a resting background, for when there are too few of them to read
 * as a calendar.
 */
const ToggleGrid = ({
  'aria-label': ariaLabel,
  columns = 7,
  onToggle,
  options,
  selected,
  soft = true,
}) => (
  <Box
    role='group'
    aria-label={ariaLabel}
    sx={{
      display: 'grid',
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    }}
  >
    {options.map(({ label, name, value }) => {
      const isSelected = selected.includes(value)
      return (
        <Box
          key={value}
          component='button'
          type='button'
          aria-label={name}
          aria-pressed={isSelected}
          onClick={() => onToggle(value)}
          sx={{
            alignItems: 'center',
            appearance: 'none',
            background: 'none',
            border: 0,
            borderRadius: 'md',
            color: 'text.primary',
            cursor: 'pointer',
            display: 'flex',
            font: 'inherit',
            justifyContent: 'center',
            minHeight: 44,
            p: 0,
            WebkitTapHighlightColor: 'transparent',
            '@media (hover: hover)': {
              '&:hover > span': {
                bgcolor: isSelected
                  ? 'primary.solidHoverBg'
                  : 'neutral.softHoverBg',
              },
            },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'focusVisible',
              outlineOffset: -2,
            },
          }}
        >
          <Box
            component='span'
            sx={{
              alignItems: 'center',
              borderRadius: SIZE / 2,
              display: 'flex',
              fontSize: 'sm',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: isSelected ? 'lg' : 'md',
              height: SIZE,
              justifyContent: 'center',
              minWidth: SIZE,
              px: 0.5,
              transition: 'background-color 150ms ease-out',
              whiteSpace: 'nowrap',
              ...(isSelected
                ? { bgcolor: 'primary.solidBg', color: 'primary.solidColor' }
                : soft && { bgcolor: 'neutral.softBg' }),
              '@media (prefers-reduced-motion: reduce)': {
                transition: 'none',
              },
            }}
          >
            {label}
          </Box>
        </Box>
      )
    })}
  </Box>
)

export default ToggleGrid
