import { Box, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useId } from 'react'

import { surfaceSx } from './settingsStyles'

// A heading can sit above a form, a list of links, or a group of rows.
export const SettingsGroup = ({ action, children, description, title }) => {
  const headingId = useId()
  return (
    <Box component='section' aria-labelledby={headingId} sx={{ minWidth: 0 }}>
      <Box sx={{ mb: children ? 1 : 0, px: 0.5 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <Typography
            id={headingId}
            component='h2'
            level='title-sm'
            textColor='text.secondary'
            sx={{
              flex: '1 1 112px',
              fontWeight: 600,
              minWidth: 0,
              overflowWrap: 'anywhere',
            }}
          >
            {title}
          </Typography>
          {action}
        </Box>
        {description && (
          <Typography
            level='body-sm'
            textColor='text.secondary'
            sx={{ mt: 0.25 }}
          >
            {description}
          </Typography>
        )}
      </Box>
      {children}
    </Box>
  )
}
SettingsGroup.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  children: PropTypes.node,
  action: PropTypes.node,
}

const SettingsSection = ({ children, ...heading }) => (
  <SettingsGroup {...heading}>
    {children && (
      <Sheet sx={{ ...surfaceSx, px: { xs: 2, sm: 2.5 }, py: 1.5 }}>
        {children}
      </Sheet>
    )}
  </SettingsGroup>
)
SettingsSection.propTypes = SettingsGroup.propTypes
export default SettingsSection
