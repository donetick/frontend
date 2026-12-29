import { Box } from '@mui/joy'
import Portal from '@mui/material/Portal'
import PropTypes from 'prop-types'

import { viewportMedia } from '../../constants/responsive'
import { useBottomControlRef } from '../../hooks/useBottomControlRef'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useScrollDirection } from '../../hooks/useScrollDirection'
import { getSafeBottom } from '../../utils/SafeAreaUtils'

// Wraps a page's floating action button(s) so they hide on scroll-down and
// reappear on scroll-up on mobile, matching MobileBottomNav's behavior.
const ScrollHideFab = ({ children, sx }) => {
  const controlRef = useBottomControlRef()
  const isMobile = useResponsiveQuery('mobile')
  const hidden = useScrollDirection({ enabled: isMobile })

  // Keep viewport controls out of transformed route-animation ancestors.
  return (
    <Portal>
      <Box
        ref={isMobile ? controlRef : undefined}
        sx={{
          position: 'fixed',
          // Set here so the button sits in the same spot on every page.
          bottom: getSafeBottom(16),
          // Clears the bottom navigation.
          [viewportMedia.mobile]: { bottom: getSafeBottom(72) },
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 2,
          zIndex: 100,
          // Sit just past the desktop navigation rail on whichever side it is
          // anchored to (inline-start, so the right edge in RTL), and follow it
          // when it expands so the expanded rail never covers the FAB.
          insetInlineStart: 'calc(var(--app-navigation-offset, 0px) + 10px)',
          // translateY alone isn't reliable here: some FABs have relatively
          // positioned children (secondary buttons, shortcut hints) that
          // visually overflow the wrapper's own layout box, so a percentage
          // shift can leave a sliver on screen. Opacity + pointer-events
          // guarantee it's actually gone, with a generous translate on top
          // so it also slides out of the way.
          opacity: hidden ? 0 : 1,
          pointerEvents: hidden ? 'none' : 'auto',
          transform: hidden ? 'translateY(150px)' : 'translateY(0)',
          transition:
            'transform 220ms ease, opacity 220ms ease, inset-inline-start 200ms ease',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          ...sx,
        }}
      >
        {children}
      </Box>
    </Portal>
  )
}

ScrollHideFab.propTypes = {
  children: PropTypes.node.isRequired,
  sx: PropTypes.object,
}

export default ScrollHideFab
