import { Checkbox, List, ListItem } from '@mui/joy'

/** One choice out of a few short ones, all visible at once. */
const Pills = ({ 'aria-label': ariaLabel, onChange, options, value }) => (
  <List
    aria-label={ariaLabel}
    orientation='horizontal'
    wrap
    sx={{ '--List-gap': '8px', '--ListItem-radius': '20px', p: 0 }}
  >
    {options.map(option => (
      <ListItem key={option.value}>
        <Checkbox
          checked={option.value === value}
          disableIcon
          overlay
          variant='soft'
          label={option.label}
          onChange={() => onChange(option.value)}
        />
      </ListItem>
    ))}
  </List>
)

export default Pills
