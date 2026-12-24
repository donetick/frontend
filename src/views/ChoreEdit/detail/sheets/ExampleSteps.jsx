import { ArrowForward } from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'

/** What a choice leads to, played out step by step up to the last one. */
const ExampleSteps = ({ children, steps, title }) => (
  <Box sx={{ pt: 0.5 }}>
    <Typography level='body-sm' sx={{ color: 'text.secondary', mb: 1 }}>
      {title}
    </Typography>
    <Box
      component='ol'
      sx={{ alignItems: 'flex-end', display: 'flex', gap: 1, m: 0, p: 0 }}
    >
      {steps.map(({ label, name, tile }, index) => {
        const isLast = index === steps.length - 1
        return (
          <Box
            key={name}
            component='li'
            sx={{
              alignItems: 'flex-end',
              display: 'flex',
              gap: 1,
              listStyle: 'none',
            }}
          >
            {index > 0 && (
              <ArrowForward
                aria-hidden
                className='rtl-flip'
                sx={{ color: 'text.tertiary', fontSize: 18, mb: 2.75 }}
              />
            )}
            <Box
              sx={{
                alignItems: 'center',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.5,
              }}
            >
              <Typography
                level='body-xs'
                sx={{
                  color: isLast ? 'text.primary' : 'text.secondary',
                  fontWeight: isLast ? 'lg' : 'md',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </Typography>
              {tile}
            </Box>
          </Box>
        )
      })}
    </Box>
    <Typography
      aria-live='polite'
      level='body-sm'
      sx={{ color: 'text.secondary', mt: 1 }}
    >
      {children}
    </Typography>
  </Box>
)

export default ExampleSteps
