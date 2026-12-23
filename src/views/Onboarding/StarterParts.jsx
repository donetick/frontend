import { Box, Typography } from '@mui/joy'

import { OnboardingProgress } from './OnboardingParts'

export const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

export const enter = (delay = 0) => ({
  animation: `starterIn 520ms ${EASE} ${delay}ms both`,
  '@keyframes starterIn': {
    from: { opacity: 0, transform: 'translateY(12px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

export const Shell = ({ children, progress }) => (
  <Box
    component='main'
    sx={{
      minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      px: 3,
      pb: 3,
      bgcolor: 'background.body',
    }}
  >
    <OnboardingProgress value={progress} />
    <Box
      sx={{
        width: '100%',
        maxWidth: 420,
        my: 'auto',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {children}
    </Box>
  </Box>
)

export const Heading = ({ subtitle, title }) => (
  <Box sx={{ textAlign: 'center', mb: 3, ...enter(0) }}>
    <Typography
      level='h1'
      sx={{
        fontSize: '1.75rem',
        fontWeight: 700,
        letterSpacing: '-0.02em',
        textWrap: 'balance',
      }}
    >
      {title}
    </Typography>
    <Typography
      level='body-md'
      sx={{ mt: 1, color: 'text.secondary', textWrap: 'pretty' }}
    >
      {subtitle}
    </Typography>
  </Box>
)
