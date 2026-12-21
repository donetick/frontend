import { Container } from '@mui/joy'
import { Navigate } from 'react-router-dom'

import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import SettingsNav from './SettingsNav'

const SettingsOverview = () => {
  const isDesktop = useResponsiveQuery('desktopNav')
  // The list is already on screen beside every page, so open the first one.
  if (isDesktop) return <Navigate to='/settings/profile' replace />
  return (
    <Container maxWidth='sm' sx={{ pb: 3, pt: 2 }}>
      <SettingsNav />
    </Container>
  )
}
export default SettingsOverview
