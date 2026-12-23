import { Box, Link, Typography } from '@mui/joy'

export const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

export const enter = (delay = 0) => ({
  animation: `onboardingIn 520ms ${EASE} ${delay}ms both`,
  '@keyframes onboardingIn': {
    from: { opacity: 0, transform: 'translateY(12px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

/**
 * How far along setup is, in percent. Without step numbers, because the count
 * depends on the answers. Decorative: every screen has its own heading.
 */
export const OnboardingProgress = ({ value }) => (
  <Box
    aria-hidden
    sx={{
      width: '100%',
      maxWidth: 420,
      height: 6,
      mt: 3,
      mb: 2,
      flex: '0 0 auto',
      borderRadius: '999px',
      bgcolor: 'neutral.softBg',
      overflow: 'hidden',
    }}
  >
    <Box
      sx={{
        width: `${value}%`,
        height: '100%',
        borderRadius: 'inherit',
        bgcolor: 'primary.500',
      }}
    />
  </Box>
)

export const OnboardingShell = ({ children, progress }) => (
  <Box
    component='main'
    sx={{
      minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      px: 3,
      pb: 'calc(var(--safe-area-inset-bottom, 0px) + 24px)',
      bgcolor: 'background.body',
    }}
  >
    {progress && <OnboardingProgress value={progress} />}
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

export const OnboardingHeading = ({ subtitle, title }) => (
  <Box
    sx={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      gap: 1.5,
      mb: 4,
      ...enter(60),
    }}
  >
    <Typography
      level='h1'
      sx={{
        fontSize: '2rem',
        fontWeight: 700,
        letterSpacing: '-0.02em',
        textWrap: 'balance',
        overflowWrap: 'anywhere',
      }}
    >
      {title}
    </Typography>
    <Typography
      level='body-md'
      sx={{ color: 'text.secondary', maxWidth: '34ch', textWrap: 'pretty' }}
    >
      {subtitle}
    </Typography>
  </Box>
)

/**
 * A halo'd icon standing in for the vignette on the join path: there is
 * nothing to illustrate about someone else's circle yet, so it borrows the
 * glow WorkspaceReadyView puts behind its logo.
 */
export const IconHalo = ({ icon }) => (
  <Box
    sx={{
      position: 'relative',
      display: 'grid',
      placeItems: 'center',
      alignSelf: 'center',
      width: 84,
      height: 84,
      mb: 2,
      '&::before': {
        content: '""',
        position: 'absolute',
        width: 140,
        height: 140,
        borderRadius: '50%',
        bgcolor: 'primary.softBg',
        opacity: 0.6,
        filter: 'blur(28px)',
      },
      '& > *': { position: 'relative' },
      ...enter(0),
    }}
  >
    <Box
      sx={{
        width: 72,
        height: 72,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'background.surface',
        border: '1px solid',
        borderColor: 'divider',
        color: 'primary.plainColor',
        '& svg': { fontSize: '2rem' },
      }}
    >
      {icon}
    </Box>
  </Box>
)

export const QuietLink = props => (
  <Link
    component='button'
    type='button'
    level='body-sm'
    color='neutral'
    underline='hover'
    sx={{ minHeight: 44 }}
    {...props}
  />
)
