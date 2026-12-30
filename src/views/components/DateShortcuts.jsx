import { Box, Checkbox, List, ListItem } from '@mui/joy'
import PropTypes from 'prop-types'

const DateShortcuts = ({ disabled = false, isSelected, onSelect, options }) => (
  <List
    orientation='horizontal'
    wrap
    sx={{ '--List-gap': '8px', '--ListItem-radius': '20px', mb: 1.5 }}
  >
    {options.map(([key, label, Icon]) => (
      <ListItem key={key}>
        <Checkbox
          checked={isSelected(key)}
          disabled={disabled}
          onChange={() => onSelect(key)}
          overlay
          disableIcon
          variant='soft'
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Icon sx={{ fontSize: 14 }} />
              {label}
            </Box>
          }
        />
      </ListItem>
    ))}
  </List>
)

DateShortcuts.propTypes = {
  options: PropTypes.arrayOf(PropTypes.array).isRequired,
  isSelected: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
}

export default DateShortcuts
