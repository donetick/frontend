import { CheckRounded } from '@mui/icons-material'
import { Box, Link, Typography } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'

import { MOTION } from '../../constants/motion'
import { swipeSx, useScreenSwipe } from './useScreenSwipe'

export const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** Part of a screen coming in, from the side set by screenMotion.js. */
export const enter = (delay = 0) => ({
  animation: `onboardingIn 520ms ${EASE} ${delay}ms both`,
  '@keyframes onboardingIn': {
    from: {
      opacity: 0,
      transform:
        'translate3d(var(--screen-enter-x, 0px), var(--screen-enter-y, 12px), 0)',
    },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
})

/** Something new on a screen that is already there. */
export const reveal = {
  animation: `onboardingReveal ${MOTION.modal}ms ${MOTION.easeOut} both`,
  '@keyframes onboardingReveal': {
    from: { opacity: 0, transform: 'translateY(-8px)' },
    to: { opacity: 1, transform: 'none' },
  },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}

/** The round check of a task or an answer. Fills in, and empties again. */
export const CheckCircle = ({ isChecked }) => (
  <Box
    aria-hidden='true'
    sx={{
      flex: '0 0 auto',
      width: 22,
      height: 22,
      borderRadius: '50%',
      display: 'grid',
      placeItems: 'center',
      border: '2px solid',
      borderColor: isChecked ? 'primary.500' : 'neutral.outlinedBorder',
      bgcolor: isChecked ? 'primary.500' : 'transparent',
      color: 'common.white',
      '--Icon-color': 'currentColor',
      transition: `background-color ${MOTION.popup}ms ${EASE}, border-color ${MOTION.popup}ms ${EASE}`,
      '& svg': {
        fontSize: '0.9rem',
        opacity: isChecked ? 1 : 0,
        transform: isChecked ? 'none' : 'scale(0.6)',
        transition: `opacity ${MOTION.popup}ms ${EASE}, transform ${MOTION.popup}ms ${EASE}`,
      },
      '@media (prefers-reduced-motion: reduce)': {
        '&, & svg': { transition: 'none' },
      },
    }}
  >
    <CheckRounded />
  </Box>
)

// Every screen draws its own bar, so it has to start where the last one was.
let shownProgress = 0

/**
 * How far along setup is, in percent. Without step numbers, because the count
 * depends on the answers. Drawn like the dots under the slides. Decorative:
 * every screen has its own heading.
 */
const OnboardingProgress = ({ value }) => {
  const [from] = useState(shownProgress)
  useEffect(() => {
    shownProgress = value
  }, [value])
  const filledTo = percent =>
    `translateX(calc(${percent - 100}% * var(--fill-sign)))`
  return (
    <Box
      aria-hidden
      sx={{
        width: 96,
        height: 6,
        mt: 2.5,
        mb: 2,
        flex: '0 0 auto',
        borderRadius: '999px',
        bgcolor: 'neutral.softBg',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          height: '100%',
          borderRadius: 'inherit',
          bgcolor: 'primary.500',
          '--fill-sign': 1,
          '[dir="rtl"] &': { '--fill-sign': -1 },
          transform: filledTo(value),
          animation: `progressFrom${from} 520ms ${EASE} backwards`,
          [`@keyframes progressFrom${from}`]: {
            from: { transform: filledTo(from) },
          },
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }}
      />
    </Box>
  )
}

/**
 * `footer` holds the buttons of a screen that can grow past the phone: it
 * stays at the bottom, where the slides have theirs. `isTopAligned` keeps a
 * field from moving while what is under it grows. `onSwipeBack` and
 * `onSwipeForward` are for screens that can also be swiped (see
 * useScreenSwipe.js).
 */
export const OnboardingShell = ({
  children,
  footer,
  isTopAligned,
  onSwipeBack,
  onSwipeForward,
  progress,
}) => {
  const swipe = useScreenSwipe({
    onBack: onSwipeBack,
    onForward: onSwipeForward,
  })
  const footerRef = useRef(null)
  const hasFooter = Boolean(footer)

  // Lets toasts stack above the buttons; see NotificationProvider.
  useEffect(() => {
    if (!hasFooter) return
    const node = footerRef.current
    const root = document.documentElement
    const observer = new ResizeObserver(() =>
      root.style.setProperty(
        '--bottom-action-bar-height',
        `${node.offsetHeight}px`,
      ),
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--bottom-action-bar-height')
    }
  }, [hasFooter])

  return (
    <Box
      component='main'
      {...swipe}
      sx={{
        ...((onSwipeBack || onSwipeForward) && swipeSx),
        minHeight: 'calc(100dvh - var(--safe-area-inset-top, 0px))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        px: 3,
        pb: footer ? 0 : 'calc(var(--safe-area-inset-bottom, 0px) + 24px)',
        bgcolor: 'background.body',
        // The glow behind the pictures is wider than a phone.
        overflowX: 'clip',
      }}
    >
      {progress && <OnboardingProgress value={progress} />}
      <Box
        data-screen-part='content'
        sx={{
          width: '100%',
          maxWidth: 420,
          mt: isTopAligned ? 4 : 'auto',
          mb: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {children}
      </Box>
      {footer && (
        <Box
          ref={footerRef}
          data-screen-part='footer'
          sx={{
            position: 'sticky',
            bottom: 0,
            zIndex: 2,
            width: '100%',
            maxWidth: 420,
            pt: 3,
            pb: 'calc(var(--safe-area-inset-bottom, 0px) + 12px)',
            textAlign: 'center',
            background:
              'linear-gradient(to bottom, transparent, var(--joy-palette-background-body) 20px)',
          }}
        >
          {footer}
        </Box>
      )}
    </Box>
  )
}

export const OnboardingHeading = ({ mb = 4, subtitle, title }) => (
  <Box
    sx={{
      // Above the glow of a picture that comes after it.
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      gap: 1.5,
      mb,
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
    {subtitle && (
      <Typography
        level='body-md'
        sx={{ color: 'text.secondary', maxWidth: '34ch', textWrap: 'pretty' }}
      >
        {subtitle}
      </Typography>
    )}
  </Box>
)

/**
 * One of a few answers side by side, in the shape of the Speak / Snap / Type
 * tiles on the slides. Goes in a `radiogroup`.
 */
export const ChoiceTile = ({
  children,
  detail,
  disabled,
  icon,
  isActive,
  onClick,
}) => (
  <Box
    component='button'
    type='button'
    role='radio'
    aria-checked={isActive}
    disabled={disabled}
    onClick={onClick}
    sx={{
      flex: 1,
      minWidth: 0,
      minHeight: 64,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 0.375,
      px: 0.5,
      py: 1,
      borderRadius: '14px',
      border: '1px solid',
      borderColor: isActive ? 'primary.500' : 'divider',
      bgcolor: isActive ? 'primary.softBg' : 'background.surface',
      boxShadow: isActive ? 'none' : 'xs',
      color: 'text.primary',
      font: 'inherit',
      fontSize: '0.75rem',
      fontWeight: 600,
      lineHeight: 1.3,
      '@media (max-width: 380px)': { px: 0.25, fontSize: '0.6875rem' },
      cursor: 'pointer',
      transform: isActive ? 'translateY(-2px)' : 'none',
      transition: `transform 200ms ${EASE}, border-color 200ms ${EASE}, background-color 200ms ${EASE}`,
      '&:active': { transform: 'scale(0.97)' },
      '@media (prefers-reduced-motion: reduce)': {
        '&, &:active': { transform: 'none' },
        transition: 'none',
      },
      '& svg': {
        fontSize: '1.25rem',
        color: isActive ? 'primary.plainColor' : 'text.secondary',
      },
      '&:focus-visible': {
        outline: '2px solid',
        outlineColor: 'primary.500',
        outlineOffset: '2px',
      },
    }}
  >
    {icon}
    <span>{children}</span>
    {detail && (
      <Typography level='body-xs' textColor='text.secondary'>
        {detail}
      </Typography>
    )}
  </Box>
)

/** The quiet Back / Skip pair under a screen's main button. */
export const FooterLinks = ({ children }) => (
  <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2.5, mt: 0.5 }}>
    {children}
  </Box>
)

/**
 * A halo'd icon standing in for the vignette on the join path: there is
 * nothing to illustrate about someone else's circle yet, so it borrows the
 * glow of the vignettes. Children replace the icon and its ring. With
 * `isWaiting` the glow breathes, for a screen that is checking on its own.
 */
export const IconHalo = ({ children, icon, isWaiting }) => (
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
        ...(isWaiting && {
          animation: 'haloBreathe 2400ms ease-in-out infinite alternate',
          '@keyframes haloBreathe': {
            from: { opacity: 0.4, transform: 'scale(0.9)' },
            to: { opacity: 0.9, transform: 'scale(1.1)' },
          },
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }),
      },
      '& > *': { position: 'relative' },
      ...enter(0),
    }}
  >
    {children ?? (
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
    )}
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
