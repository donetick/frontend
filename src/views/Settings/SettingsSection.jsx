import { Box, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useId } from 'react'

// Shared with Profile and Circle: quiet surfaces, one clear heading per group.
// `description` is for what the title cannot say, not for restating it.
const SettingsSection = ({ action, children, description, title }) => {
  const headingId = useId()
  return (
    <Sheet
      component='section'
      aria-labelledby={headingId}
      sx={{
        bgcolor: 'background.surface',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 'lg',
        px: { xs: 2, sm: 2.5 },
        py: 1.5,
        minWidth: 0,
      }}
    >
      <Box sx={{ mb: 1 }}>
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 32 }}
        >
          <Typography
            id={headingId}
            component='h3'
            level='title-sm'
            sx={{ flex: 1, minWidth: 0 }}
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
    </Sheet>
  )
}
SettingsSection.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  children: PropTypes.node,
  action: PropTypes.node,
}
export default SettingsSection
