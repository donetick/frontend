import { Box } from '@mui/joy'
import { useEffect, useRef } from 'react'

import { viewportMedia } from '../../../constants/responsive'
import { getSafeBottom } from '../../../utils/SafeAreaUtils'

export const ACTION_BAR_CLEARANCE = 136

/** Keeps the page's main action in reach without scrolling. */
const ActionBar = ({ children }) => {
  const barRef = useRef(null)

  // Lets toasts stack above the bar; see NotificationProvider.
  useEffect(() => {
    const node = barRef.current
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
  }, [])

  return (
    <Box
      component='footer'
      ref={barRef}
      sx={{
        bgcolor: 'background.body',
        borderTop: '1px solid',
        borderColor: 'divider',
        bottom: 0,
        mt: 'auto',
        position: 'sticky',
        py: 1.5,
        zIndex: 'var(--joy-zIndex-badge)',
        // Phones get a thumb-reach bar at the screen edge even when the task
        // is too short to fill the page.
        [viewportMedia.mobile]: {
          insetInline: 0,
          pb: getSafeBottom(12),
          position: 'fixed',
          px: 2,
        },
      }}
    >
      {children}
    </Box>
  )
}

export default ActionBar
