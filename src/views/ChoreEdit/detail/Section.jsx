import { Box, Typography } from '@mui/joy'

const Section = ({ aside, children, title }) => (
  <Box component='section' sx={{ mt: 3 }}>
    <Box
      sx={{
        alignItems: 'center',
        display: 'flex',
        justifyContent: 'space-between',
        mb: 0.5,
        minHeight: 32,
      }}
    >
      <Typography component='h2' level='title-md'>
        {title}
      </Typography>
      {aside}
    </Box>
    {children}
  </Box>
)

export default Section
