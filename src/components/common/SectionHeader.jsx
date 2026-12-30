import { Box, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { Link } from 'react-router-dom'

const compactActionSx = {
  color: 'primary.plainColor',
  fontWeight: 550,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
}

export const SectionHeaderButton = props => (
  <Typography
    component='button'
    type='button'
    level='body-xs'
    sx={{
      ...compactActionSx,
      background: 'none',
      border: 0,
      p: 0,
      cursor: 'pointer',
      minHeight: 44,
      minWidth: 44,
      my: -1.5,
    }}
    {...props}
  />
)

const SectionHeader = ({
  action,
  actionTo,
  children,
  compact = false,
  title,
}) => (
  <Box
    sx={{
      alignItems: compact ? 'baseline' : 'center',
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
      sx={{ mr: 'auto', fontWeight: 650, letterSpacing: '0.01em' }}
    >
      {title}
    </Typography>
    {children}
    {action && (
      <Typography
        component={Link}
        to={actionTo}
        level={compact ? 'body-xs' : 'body-sm'}
        sx={
          compact
            ? compactActionSx
            : {
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 44,
                minWidth: 44,
                justifyContent: 'end',
                my: -1.5,
                color: 'text.primary',
                fontWeight: 550,
                textDecoration: 'underline',
                textUnderlineOffset: '3px',
              }
        }
      >
        {action}
      </Typography>
    )}
  </Box>
)

SectionHeader.propTypes = {
  action: PropTypes.string,
  actionTo: PropTypes.string,
  children: PropTypes.node,
  compact: PropTypes.bool,
  title: PropTypes.string.isRequired,
}

export default SectionHeader
