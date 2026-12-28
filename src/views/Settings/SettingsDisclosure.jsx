import { ExpandMoreRounded } from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useId, useState } from 'react'

const SettingsDisclosure = ({ children, title, value }) => {
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        aria-expanded={open}
        aria-controls={id}
        variant='plain'
        color='neutral'
        onClick={() => setOpen(!open)}
        sx={{
          width: '100%',
          minHeight: 52,
          px: { xs: 2, sm: 2.5 },
          py: 1,
          textAlign: 'start',
          borderRadius: 0,
          gap: 1,
        }}
      >
        <Typography level='title-sm' sx={{ flex: 1, overflowWrap: 'anywhere' }}>
          {title}
        </Typography>
        {value && (
          <Typography
            level='body-sm'
            textColor='text.secondary'
            sx={{ maxWidth: '50%', overflowWrap: 'anywhere', fontWeight: 400 }}
          >
            {value}
          </Typography>
        )}
        <ExpandMoreRounded
          sx={{
            transform: open ? 'rotate(180deg)' : 'none',
            color: 'text.tertiary',
          }}
        />
      </Button>
      <Box
        hidden={!open}
        id={id}
        sx={{
          borderTop: '1px solid',
          borderColor: 'divider',
          px: { xs: 2, sm: 2.5 },
          bgcolor: 'background.body',
        }}
      >
        {children}
      </Box>
    </>
  )
}
SettingsDisclosure.propTypes = {
  title: PropTypes.string.isRequired,
  value: PropTypes.string,
  children: PropTypes.node.isRequired,
}
export default SettingsDisclosure
