import { Radio, RadioGroup } from '@mui/joy'
import PropTypes from 'prop-types'

// Two or three short, mutually exclusive choices on a single line.
const SettingsSegmented = ({ label, name, onChange, options, value }) => (
  <RadioGroup
    aria-label={label}
    name={name}
    orientation='horizontal'
    value={value}
    onChange={event => onChange(event.target.value)}
    sx={{
      bgcolor: 'background.level1',
      borderRadius: 'md',
      gap: 0.25,
      maxWidth: '100%',
      minHeight: 40,
      p: 0.375,
    }}
  >
    {options.map(option => (
      <Radio
        key={option.value}
        color='neutral'
        disableIcon
        label={option.label}
        value={option.value}
        variant='plain'
        sx={{
          alignItems: 'center',
          m: 0,
          minWidth: 0,
          px: 1.5,
          '& .MuiRadio-label': { fontSize: 'sm', textAlign: 'center' },
        }}
        slotProps={{
          action: ({ checked }) => ({
            sx: {
              borderRadius: 'sm',
              ...(checked && {
                bgcolor: 'background.surface',
                boxShadow: 'sm',
                '&:hover': { bgcolor: 'background.surface' },
              }),
            },
          }),
          // Extends the 34px segment to a full touch target.
          input: { sx: { height: 'calc(100% + 10px)', top: -5 } },
          label: ({ checked }) => ({
            sx: {
              color: checked ? 'text.primary' : 'text.secondary',
              fontWeight: checked ? 600 : 500,
            },
          }),
        }}
      />
    ))}
  </RadioGroup>
)
SettingsSegmented.propTypes = {
  label: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.node.isRequired,
      value: PropTypes.string.isRequired,
    }),
  ).isRequired,
  value: PropTypes.string.isRequired,
}
export default SettingsSegmented
