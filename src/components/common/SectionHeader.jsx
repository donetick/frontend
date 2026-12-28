import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { Link } from 'react-router-dom'

const SectionHeader = ({ action, actionTo, title }) => (
  <Box
    sx={{
      alignItems: 'baseline',
      display: 'flex',
      gap: 2,
      justifyContent: 'space-between',
      mb: 1.25,
      mt: 2.25,
    }}
  >
    <Typography
      component='h2'
      level='title-sm'
      sx={{ fontWeight: 650, letterSpacing: '0.01em' }}
    >
      {title}
    </Typography>
    {action && (
      <Typography
        component={Link}
        to={actionTo}
        level='body-xs'
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: 44,
          my: -1.5,
          color: 'primary.softColor',
          fontWeight: 550,
          textDecoration: 'none',
          '&:hover': { textDecoration: 'underline' },
        }}
      >
        {action}
      </Typography>
    )}
  </Box>
)

SectionHeader.propTypes = {
  action: PropTypes.string,
  actionTo: PropTypes.string,
  title: PropTypes.string.isRequired,
}

export default SectionHeader
