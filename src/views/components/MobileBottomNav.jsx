import { MenuRounded } from '@mui/icons-material'
import { Box, Sheet, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { NAV_ICONS } from '../../constants/navigationIcons'
import { useBottomControlRef } from '../../hooks/useBottomControlRef'
import { setMobileBottomNavVisible } from '../../hooks/useMobileBottomNavVisible'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useScrollDirection } from '../../hooks/useScrollDirection'
import {
  BOTTOM_NAV_ITEM_POOL,
  getBottomNavHideLabels,
  getEnabledBottomNavItems,
  isMobileBottomNavEligible,
  isNavItemActive,
} from '../../utils/BottomNavConfig'
import { ONBOARDING_ROUTES } from '../../utils/Onboarding'

const HIDDEN_ROUTES = [
  '/signup',
  '/login',
  '/auth',
  '/forgot-password',
  '/password/update',
  '/account/delete',
  '/welcome',
  ...ONBOARDING_ROUTES,
  '/circle/join',
  '/landing',
  '/privacy',
  '/terms',
  '/search',
]

// The editor and the task view own the bottom edge with their own action bars.
// The timer and history views do not, so they keep the nav.
const isTaskDetailRoute = pathname =>
  /^\/chores\/[^/]+(\/edit)?$/.test(pathname)

const NavItem = ({ active, hideLabel, icon, label, onClick, to }) => {
  const content = (
    <>
      <Box
        sx={{
          alignItems: 'center',
          bgcolor: active ? 'primary.softBg' : 'transparent',
          borderRadius: 999,
          color: active ? 'text.primary' : 'text.secondary',
          display: 'flex',
          height: 30,
          justifyContent: 'center',
          transition:
            'background-color 180ms ease, color 180ms ease, transform 180ms ease',
          width: 48,
          '& svg': { color: 'inherit', fontSize: 23 },
        }}
      >
        {icon}
      </Box>
      {!hideLabel && (
        <Typography
          level='body-xs'
          sx={{
            color: active ? 'text.primary' : 'text.secondary',
            fontSize: 11,
            fontWeight: active ? 700 : 550,
            lineHeight: 1,
          }}
        >
          {label}
        </Typography>
      )}
    </>
  )

  return (
    <Box
      {...(to ? { component: Link, to } : { component: 'button', onClick })}
      aria-current={active ? 'page' : undefined}
      aria-label={hideLabel ? label : undefined}
      type={to ? undefined : 'button'}
      sx={{
        alignItems: 'center',
        background: 'none',
        border: 0,
        color: 'inherit',
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        gap: hideLabel ? 0 : 0.5,
        justifyContent: 'center',
        minHeight: 58,
        minWidth: 0,
        p: 0,
        textDecoration: 'none',
        WebkitTapHighlightColor: 'transparent',
        '&:active > div:first-of-type': { transform: 'scale(.92)' },
      }}
    >
      {content}
    </Box>
  )
}

NavItem.propTypes = {
  active: PropTypes.bool.isRequired,
  hideLabel: PropTypes.bool,
  icon: PropTypes.node.isRequired,
  label: PropTypes.string.isRequired,
  onClick: PropTypes.func,
  to: PropTypes.string,
}

const MobileBottomNav = () => {
  const { t } = useTranslation('common')
  const controlRef = useBottomControlRef()
  const isMobile = useResponsiveQuery('mobile')
  const location = useLocation()
  const navigate = useNavigate()

  // Reread whenever the settings page saves, so a reorder/swap shows up
  // without a reload.
  const [items, setItems] = useState(getEnabledBottomNavItems)
  const [hideLabels, setHideLabels] = useState(getBottomNavHideLabels)
  useEffect(() => {
    const onConfigChanged = () => {
      setItems(getEnabledBottomNavItems())
      setHideLabels(getBottomNavHideLabels())
    }
    window.addEventListener('bottomNavConfigChanged', onConfigChanged)
    return () =>
      window.removeEventListener('bottomNavConfigChanged', onConfigChanged)
  }, [])

  const hidden =
    !isMobileBottomNavEligible(isMobile) ||
    HIDDEN_ROUTES.some(route => location.pathname.startsWith(route)) ||
    isTaskDetailRoute(location.pathname)

  const scrolledAway = useScrollDirection({ enabled: isMobile && !hidden })

  // Notifications use the centered mobile layout when the tabs are present.
  useEffect(() => {
    setMobileBottomNavVisible(!hidden)
    return () => setMobileBottomNavVisible(false)
  }, [hidden])

  if (hidden) return null

  // More stands in for every destination that has no slot of its own.
  const moreActive =
    location.pathname === '/more' ||
    BOTTOM_NAV_ITEM_POOL.some(
      item =>
        isNavItemActive(item, location.pathname) &&
        !items.some(({ id }) => id === item.id),
    )

  const barHeight = hideLabels ? 46 : 56

  return (
    <>
      <Sheet
        component='nav'
        ref={controlRef}
        aria-label={t('navigation.mobileNavigation', {
          defaultValue: 'Primary navigation',
        })}
        variant='plain'
        sx={{
          alignItems: 'flex-start',
          bgcolor: 'background.body',
          borderTop: '1px solid',
          borderColor: 'divider',
          bottom: 0,
          boxShadow: '0 -8px 24px rgba(0, 0, 0, .06)',
          display: 'flex',
          height: `calc(${barHeight}px + var(--safe-area-inset-bottom, 0px))`,
          insetInline: 0,
          pb: 'var(--safe-area-inset-bottom, 0px)',
          position: 'fixed',
          transform: scrolledAway ? 'translateY(100%)' : 'translateY(0)',
          transition: 'transform 220ms ease',
          zIndex: 'var(--joy-zIndex-popup)',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        }}
      >
        {items.map(item => {
          const Icon = NAV_ICONS[item.iconName]
          return (
            <NavItem
              key={item.id}
              active={isNavItemActive(item, location.pathname)}
              hideLabel={hideLabels}
              icon={<Icon />}
              label={t(item.translationKey, {
                defaultValue: item.translationDefault,
              })}
              to={item.action ? undefined : item.to}
              onClick={
                item.action === 'search' ? () => navigate('/search') : undefined
              }
            />
          )
        })}
        <NavItem
          active={moreActive}
          hideLabel={hideLabels}
          icon={<MenuRounded />}
          label={t('navigation.more', { defaultValue: 'More' })}
          to='/more'
        />
      </Sheet>

      <Box
        aria-hidden='true'
        sx={{
          height: `calc(${barHeight}px + var(--safe-area-inset-bottom, 0px))`,
        }}
      />
    </>
  )
}

export default MobileBottomNav
