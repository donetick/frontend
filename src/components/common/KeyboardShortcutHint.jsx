import { Chip } from '@mui/joy'
import PropTypes from 'prop-types'

/**
 * A component that displays keyboard shortcut hints as small chips
 * Only visible on non-mobile devices
 * Supports platform-specific shortcuts (Cmd on Mac, Ctrl on Windows) and Shift key
 */
function KeyboardShortcutHint({
  shortcut,
  show = true,
  sx = {},
  withCmd = true, // Legacy prop for backward compatibility
  withCtrl,
  withShift = false,
  ...props
}) {
  if (!show) return null

  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0
  const modifierKey = isMac ? '⌘' : 'Ctrl'

  // Build the shortcut display string
  let displayShortcut = ''
  // Support both withCmd and withCtrl for backward compatibility
  const shouldShowModifier = withCmd || withCtrl
  if (shouldShowModifier) {
    displayShortcut += modifierKey
  }
  if (withShift) {
    displayShortcut += (displayShortcut ? ' + ' : '') + 'Shift'
  }
  if (shortcut) {
    displayShortcut += (displayShortcut ? ' + ' : '') + shortcut
  }

  return (
    <Chip
      size='sm'
      variant='outlined'
      color='neutral'
      sx={{
        fontSize: '0.75rem',
        maxHeight: '1.5rem',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontWeight: '500',
        letterSpacing: '0.025em',
        border: '1px solid',
        borderColor: 'neutral.outlinedBorder',
        // Opaque, as it often sits over a button's edge or color.
        bgcolor: 'background.surface',
        color: 'text.secondary',
        borderRadius: '8px',
        px: 0.5,
        py: 0.125,
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
        display: { xs: 'none', md: 'inline-flex' }, // Hide on mobile
        ...sx,
      }}
      {...props}
    >
      {displayShortcut}
    </Chip>
  )
}

KeyboardShortcutHint.propTypes = {
  shortcut: PropTypes.string.isRequired,
  show: PropTypes.bool,
  withCmd: PropTypes.bool,
  withCtrl: PropTypes.bool, // Legacy prop for backward compatibility
  withShift: PropTypes.bool,
  sx: PropTypes.object,
}

export default KeyboardShortcutHint
