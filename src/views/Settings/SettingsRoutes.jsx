import { Box } from '@mui/joy'
import { Outlet } from 'react-router-dom'

import PageTransition from '../../components/animations/PageTransition'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import SettingsNav from './SettingsNav'

// Phones drill from the list into a page. Desktop has room to keep the list
// beside the page, so changing section never means going back first.
const SettingsRoutes = () => {
  const isDesktop = useResponsiveQuery('desktopNav')
  if (!isDesktop) return <Outlet />
  return (
    <Box sx={{ alignItems: 'flex-start', display: 'flex' }}>
      <Box
        component='aside'
        sx={{
          borderInlineEnd: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
          height: '100dvh',
          overflowY: 'auto',
          position: 'sticky',
          pt: 'var(--safe-area-inset-top, 0px)',
          px: 1.5,
          top: 0,
          width: 254,
        }}
      >
        <SettingsNav sidebar />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <PageTransition>
          <Outlet />
        </PageTransition>
      </Box>
    </Box>
  )
}

export default SettingsRoutes
