import { Box, Checkbox, List, ListItem } from '@mui/joy'

/**
 * One choice out of a few short ones, all visible at once. For several at a
 * time, options say for themselves whether they are `selected`.
 */
const Pills = ({ 'aria-label': ariaLabel, onChange, options, size, value }) => (
  <List
    aria-label={ariaLabel}
    orientation='horizontal'
    wrap
    sx={{ '--List-gap': '8px', '--ListItem-radius': '20px', p: 0 }}
  >
    {options.map(option => (
      <ListItem key={option.value}>
        <Checkbox
          checked={option.selected ?? option.value === value}
          disabled={option.disabled}
          disableIcon
          overlay
          size={size}
          variant='soft'
          label={
            option.icon ? (
              <Box
                component='span'
                sx={{
                  alignItems: 'center',
                  display: 'flex',
                  gap: 0.5,
                  '& svg': { fontSize: 16 },
                }}
              >
                {option.icon}
                {option.label}
              </Box>
            ) : (
              option.label
            )
          }
          onChange={() => onChange(option.value)}
        />
      </ListItem>
    ))}
  </List>
)

export default Pills
