import { Box, Container } from '@mui/joy'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router-dom'

import UserProfileAvatar from '../../components/UserProfileAvatar'
import { NAV_ICONS } from '../../constants/navigationIcons'
import { useNavGroups } from '../../hooks/useNavGroups'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { getEnabledBottomNavItems } from '../../utils/BottomNavConfig'
import SyncStatusIndicator from '../components/SyncStatusIndicator'
import { SettingsList, SettingsListItem } from '../Settings/SettingsLinks'

// The last tab of the mobile bottom bar: every destination that does not
// already have a slot there. Wider screens list them in the sidebar or drawer.
const MoreView = () => {
  const { t } = useTranslation('common')
  const isMobile = useResponsiveQuery('mobile')
  const navGroups = useNavGroups()
  if (!isMobile) return <Navigate to='/' replace />

  const pinned = getEnabledBottomNavItems().map(item => item.id)
  const groups = navGroups
    .map(group => group.filter(item => !pinned.includes(item.id)))
    .filter(group => group.length > 0)

  return (
    <Container maxWidth='sm' sx={{ pb: 3, pt: 1 }}>
      {/* Cancel the buttons' own padding so the avatar meets the margin. */}
      <Box sx={{ mb: 1.5, mx: -0.75 }}>
        <UserProfileAvatar showDetails />
        <SyncStatusIndicator showLabel />
      </Box>
      <Box
        component='nav'
        aria-label={t('navigation.more')}
        sx={{ display: 'grid', gap: 2 }}
      >
        {groups.map(group => (
          <SettingsList key={group[0].id}>
            {group.map(item => (
              <SettingsListItem
                key={item.id}
                icon={NAV_ICONS[item.iconName]}
                title={t(item.translationKey)}
                to={item.action === 'search' ? '/search' : item.to}
              />
            ))}
          </SettingsList>
        ))}
      </Box>
    </Container>
  )
}

export default MoreView
