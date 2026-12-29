import { Box, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { Children } from 'react'

import { surfaceSx } from './settingsStyles'

const rowSx = { px: { xs: 2, sm: 2.5 }, py: 0.75 }

// One surface holding a run of settings, separated by hairlines. `flush` drops
// the surface for rows that already sit inside a SettingsSection.
export const SettingsRows = ({ children, flush = false }) => (
  <Sheet
    sx={{
      ...(flush ? { bgcolor: 'transparent', borderRadius: 0 } : surfaceSx),
      overflow: 'hidden',
    }}
  >
    {Children.toArray(children).map((child, index) => (
      <Box
        key={child.key}
        sx={{
          borderTop: index ? '1px solid' : 'none',
          borderColor: 'divider',
          ...(flush ? { '&& > *': { px: 0 } } : {}),
        }}
      >
        {child}
      </Box>
    ))}
  </Sheet>
)
SettingsRows.propTypes = { children: PropTypes.node, flush: PropTypes.bool }

// The settings pattern: the name on one side, its control on the other. The
// title carries the meaning; use `hint` only for a consequence or a state the
// user could not guess from it.
const SettingsRow = ({ badge, children, hint, htmlFor, id, title }) => (
  <Box
    component={htmlFor ? 'label' : 'div'}
    htmlFor={htmlFor}
    sx={{
      cursor: htmlFor ? 'pointer' : undefined,
      ...rowSx,
      alignItems: 'center',
      columnGap: 2,
      display: 'flex',
      flexWrap: 'wrap',
      minHeight: 52,
      rowGap: 0.75,
    }}
  >
    <Box sx={{ flex: '1 1 96px', minWidth: 0 }}>
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography
          id={id}
          level='title-sm'
          sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
        >
          {title}
        </Typography>
        {badge}
      </Box>
      {hint && (
        <Typography
          id={id && `${id}-hint`}
          level='body-xs'
          textColor='text.secondary'
          sx={{ overflowWrap: 'anywhere' }}
        >
          {hint}
        </Typography>
      )}
    </Box>
    {children && (
      <Box sx={{ alignItems: 'center', display: 'flex', maxWidth: '100%' }}>
        {children}
      </Box>
    )}
  </Box>
)
SettingsRow.propTypes = {
  badge: PropTypes.node,
  children: PropTypes.node,
  hint: PropTypes.node,
  htmlFor: PropTypes.string,
  id: PropTypes.string,
  title: PropTypes.node.isRequired,
}
export default SettingsRow
