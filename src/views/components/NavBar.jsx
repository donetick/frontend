import { Capacitor } from '@capacitor/core'
import { ArrowBack, MenuOpenRounded, MenuRounded } from '@mui/icons-material'
import {
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  Sheet,
  Tooltip,
  Typography,
} from '@mui/joy'
import { Fragment, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import DoneTickLogo from '../../assets/logo.svg'
import UserProfileAvatar from '../../components/UserProfileAvatar'
import { NAV_ICONS } from '../../constants/navigationIcons'
import { viewportMedia } from '../../constants/responsive'
import { useNavBarTitleContext } from '../../contexts/NavBarTitleContext'
import { useNavGroups } from '../../hooks/useNavGroups'
import { usePageHeaderConfig } from '../../hooks/usePageHeaderConfig'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useScrollDirection } from '../../hooks/useScrollDirection'
import { useGlobalSearch } from '../../search/GlobalSearchContext'
import { ONBOARDING_ROUTES } from '../../utils/Onboarding'
import NavBarLink from './NavBarLink'
import NavBarResourceSwitcher from './NavBarResourceSwitcher'
import SyncStatusIndicator from './SyncStatusIndicator'

const COMPACT_NAV_WIDTH = 60
const EXPANDED_NAV_WIDTH = 232
const PUBLIC_PAGES = ['/landing', '/privacy', '/terms']
// Entry points of the app: there is no parent to go back to from here.
const ROOT_PAGES = ['/', '/home', '/today', '/upcoming', '/chores', '/more']
const SHELL_FREE_PAGES = [
  '/signup',
  '/login',
  '/auth/oauth2',
  '/forgot-password',
  '/password/update',
  '/account/delete',
  '/login/settings',
  '/welcome',
  ...ONBOARDING_ROUTES,
  '/circle/join',
]

// Android draws the WebView under the status bar; elsewhere it starts below it.
const HEADER_SAFE_TOP =
  Capacitor.getPlatform() === 'android'
    ? 'var(--safe-area-inset-top, 0px)'
    : '0px'

const PageActionsTarget = () => {
  const { getPageActionsTargetRef } = useNavBarTitleContext()
  return (
    <Box
      ref={getPageActionsTargetRef('mobile')}
      sx={{ alignItems: 'center', display: 'flex' }}
    />
  )
}

const NavBar = () => {
  const { t } = useTranslation('common')
  const { selector: navBarSelector, title: navbarTitle } = usePageHeaderConfig()
  const { openSearch } = useGlobalSearch()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [desktopExpanded, setDesktopExpanded] = useState(
    () => window.localStorage.getItem('desktopNavExpanded') === 'true',
  )
  const isMobile = useResponsiveQuery('mobile')
  const isDesktop = useResponsiveQuery('desktopNav')
  const headerHidden = useScrollDirection({ enabled: !isDesktop })
  const mobileHeaderRef = useRef(null)

  // Share the visible header height with sticky content below the navigation.
  // With the header scrolled away, that content still stops at the status bar.
  useEffect(() => {
    const header = mobileHeaderRef.current
    const style = document.documentElement.style
    const update = () => {
      style.setProperty(
        '--app-header-offset',
        !header || isDesktop
          ? '0px'
          : headerHidden
            ? HEADER_SAFE_TOP
            : `${header.getBoundingClientRect().height}px`,
      )
    }
    update()
    const observer = new ResizeObserver(update)
    if (header) observer.observe(header)
    return () => {
      observer.disconnect()
      style.removeProperty('--app-header-offset')
    }
  }, [headerHidden, isDesktop, location.pathname])

  // Keep page content and overlays clear of the navigation's current width.
  useEffect(() => {
    const style = document.documentElement.style
    const live = desktopExpanded ? EXPANDED_NAV_WIDTH : COMPACT_NAV_WIDTH
    style.setProperty('--app-navigation-width', isDesktop ? `${live}px` : '0px')
    style.setProperty(
      '--app-navigation-offset',
      isDesktop ? `${live}px` : '0px',
    )
    return () => {
      style.removeProperty('--app-navigation-width')
      style.removeProperty('--app-navigation-offset')
    }
  }, [isDesktop, desktopExpanded])

  const navGroups = useNavGroups({
    enabled:
      !SHELL_FREE_PAGES.includes(location.pathname) &&
      !PUBLIC_PAGES.includes(location.pathname),
  })
  const linkGroups = navGroups.map(group =>
    group.map(item => {
      const Icon = NAV_ICONS[item.iconName]
      return {
        exact: item.id === 'home',
        icon: <Icon />,
        id: item.id,
        // The sidebar calls the full list by its page title.
        label: t(
          item.id === 'tasks' ? 'navigation.allTasks' : item.translationKey,
        ),
        onClick: item.action === 'search' ? () => openSearch() : undefined,
        to: item.to,
      }
    }),
  )

  // A filtered /chores view is reached from somewhere else, so it is a child
  // page even though its path is a root one.
  const isRootPage =
    ROOT_PAGES.includes(location.pathname) &&
    !searchParams.get('filterId') &&
    !location.state?.fromSearch
  const showBack = !isRootPage
  // Back replaces the menu rather than joining it. A root page has nothing to
  // go back to, so it shows the menu instead -- except on phones, where the
  // bottom nav's "More" page already lists everything.
  const showMenu = !showBack && !isMobile

  const navigateBack = () => {
    // Keep the native shortcut out of a filtered task list back to home.
    if (location.pathname === '/chores' && !location.state?.fromSearch) {
      navigate('/')
      return
    }
    // react-router tracks the entry index; 0 means this is the first entry of
    // the session (deep link, PWA cold start), where going back would leave
    // the app, so fall back to the parent list instead.
    if (window.history.state?.idx > 0) navigate(-1)
    else if (location.pathname.startsWith('/settings/'))
      navigate('/settings', { replace: true })
    else navigate('/chores', { replace: true })
  }

  const backLabel =
    location.pathname === '/search'
      ? t('backFromSearch')
      : searchParams.get('from') === 'calendar'
        ? t('backToCalendar')
        : t('back')

  const renderLeadingAction = () => (
    <>
      {showBack && (
        <IconButton
          size='md'
          variant='plain'
          onClick={navigateBack}
          aria-label={backLabel}
          title={backLabel}
          sx={{ borderRadius: 'md', minHeight: 44, minWidth: 44 }}
        >
          <ArrowBack className='rtl-flip' />
        </IconButton>
      )}
      {showMenu && (
        <IconButton
          aria-label={t('navigation.openMenu', { defaultValue: 'Open menu' })}
          title={t('navigation.openMenu', { defaultValue: 'Open menu' })}
          size='md'
          variant='plain'
          onClick={() => setDrawerOpen(true)}
          sx={{ borderRadius: 'md', minHeight: 44, minWidth: 44 }}
        >
          <MenuRounded />
        </IconButton>
      )}
    </>
  )

  const navigation = (closeOnSelect, compact = false) => (
    <List
      aria-label={t('navigation.primaryNavigation', {
        defaultValue: 'Primary navigation',
      })}
      size='md'
      sx={{ gap: 0.25, p: compact ? 0.5 : 1 }}
      onClick={closeOnSelect ? () => setDrawerOpen(false) : undefined}
    >
      {linkGroups.map((links, index) => (
        <Fragment key={links[0].id}>
          {index > 0 && <Divider sx={{ my: 1 }} />}
          {links.map(link => (
            <NavBarLink key={link.id} compact={compact} link={link} />
          ))}
        </Fragment>
      ))}
    </List>
  )

  const footer = compact => (
    <Box
      sx={{
        borderTop: '1px solid',
        borderColor: 'divider',
        p: compact ? 0.5 : 1,
      }}
    >
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? 0.5 : 0.25,
          px: compact ? 0 : 0.5,
          py: compact ? 0.5 : 0,
        }}
      >
        <Tooltip
          title={
            compact ? t('navigation.profile', { defaultValue: 'Profile' }) : ''
          }
          placement='right'
        >
          <Box
            sx={{
              alignItems: 'center',
              display: 'flex',
              height: compact ? 48 : 'auto',
              justifyContent: 'center',
              width: compact ? 48 : '100%',
            }}
          >
            <UserProfileAvatar showDetails={!compact} />
          </Box>
        </Tooltip>
        <Box
          sx={{
            alignItems: 'center',
            display: 'flex',
            height: compact ? 48 : 'auto',
            justifyContent: 'center',
            width: compact ? 48 : '100%',
          }}
        >
          <SyncStatusIndicator showLabel={!compact} />
        </Box>
      </Box>
    </Box>
  )

  if (SHELL_FREE_PAGES.includes(location.pathname)) {
    return (
      <Box aria-hidden='true' sx={{ pt: 'var(--safe-area-inset-top, 0px)' }} />
    )
  }
  if (PUBLIC_PAGES.includes(location.pathname)) return null
  if (isMobile && location.pathname === '/search') return null
  if (['www.donetick.com', 'donetick.com'].includes(window.location.hostname)) {
    return null
  }

  return (
    <>
      {isDesktop ? (
        <>
          <Box
            aria-hidden='true'
            sx={{
              flexShrink: 0,
              transition: 'width 200ms ease',
              width: desktopExpanded ? EXPANDED_NAV_WIDTH : COMPACT_NAV_WIDTH,
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
          />
          <Sheet
            component='aside'
            variant='plain'
            sx={{
              bgcolor: 'background.body',
              borderInlineEnd: '1px solid',
              borderColor: 'divider',
              boxShadow: desktopExpanded ? 'lg' : 'none',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
              fontFamily: 'var(--joy-fontFamily-body)',
              height: '100dvh',
              insetInlineStart: 0,
              overflow: 'hidden',
              position: 'fixed',
              top: 0,
              transition: 'width 200ms ease',
              width: desktopExpanded ? EXPANDED_NAV_WIDTH : COMPACT_NAV_WIDTH,
              zIndex: 'var(--joy-zIndex-popup)',
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
          >
            <Box
              sx={{
                alignItems: 'center',
                display: 'flex',
                gap: 1,
                justifyContent: desktopExpanded ? 'flex-start' : 'center',
                minHeight: 56,
                overflow: 'hidden',
                px: desktopExpanded ? 1.5 : 0,
                pt: 'var(--safe-area-inset-top, 0px)',
                whiteSpace: 'nowrap',
              }}
            >
              <Tooltip
                title={
                  desktopExpanded
                    ? t('navigation.collapseMenu', {
                        defaultValue: 'Collapse menu',
                      })
                    : t('navigation.expandMenu', {
                        defaultValue: 'Expand menu',
                      })
                }
                placement='right'
              >
                <IconButton
                  aria-label={
                    desktopExpanded
                      ? t('navigation.collapseMenu', {
                          defaultValue: 'Collapse menu',
                        })
                      : t('navigation.expandMenu', {
                          defaultValue: 'Expand menu',
                        })
                  }
                  onClick={() => {
                    const expanded = !desktopExpanded
                    setDesktopExpanded(expanded)
                    window.localStorage.setItem(
                      'desktopNavExpanded',
                      String(expanded),
                    )
                  }}
                  sx={{ flexShrink: 0 }}
                >
                  {desktopExpanded ? (
                    <MenuOpenRounded className='rtl-flip' />
                  ) : (
                    <MenuRounded />
                  )}
                </IconButton>
              </Tooltip>
              {desktopExpanded && (
                <Box
                  sx={{
                    alignItems: 'center',
                    display: 'flex',
                    gap: 1,
                    minWidth: 0,
                  }}
                >
                  <Box
                    aria-hidden='true'
                    component='img'
                    src={DoneTickLogo}
                    sx={{
                      display: 'block',
                      flexShrink: 0,
                      height: 28,
                      width: 28,
                    }}
                  />
                  <Typography
                    component='div'
                    level='title-md'
                    dir='ltr'
                    sx={{
                      alignItems: 'center',
                      color: 'text.primary',
                      display: 'flex',
                      fontFamily: 'var(--joy-fontFamily-body)',
                      fontWeight: 700,
                      letterSpacing: '-0.015em',
                      lineHeight: 1,
                      minHeight: 28,
                      userSelect: 'none',
                    }}
                  >
                    Done
                    <Box component='span' sx={{ color: 'primary.plainColor' }}>
                      tick
                    </Box>
                  </Typography>
                </Box>
              )}
            </Box>
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                overflowX: 'hidden',
                ...(!desktopExpanded && {
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  '&::-webkit-scrollbar': { display: 'none' },
                }),
              }}
            >
              {navigation(false, !desktopExpanded)}
            </Box>
            <Box sx={{ pb: 'var(--safe-area-inset-bottom, 0px)' }}>
              {footer(!desktopExpanded)}
            </Box>
          </Sheet>
        </>
      ) : (
        <>
          {/* Stays put when the header slides away, so page content never
              shows through behind the status bar. */}
          <Box
            aria-hidden='true'
            data-testid='status-bar-cover'
            sx={{
              bgcolor: 'background.body',
              height: HEADER_SAFE_TOP,
              insetInline: 0,
              pointerEvents: 'none',
              position: 'fixed',
              top: 0,
              zIndex: 'calc(var(--joy-zIndex-popup) + 1)',
              [viewportMedia.desktopNav]: { display: 'none' },
            }}
          />
          <Sheet
            ref={mobileHeaderRef}
            component='header'
            variant='plain'
            sx={{
              alignItems: 'center',
              // Use the opaque page canvas: unsupported channel variables made
              // this transparent, letting scrolling content bleed through.
              bgcolor: 'background.body',
              borderBottom: '1px solid',
              borderColor: 'divider',
              display: 'flex',
              gap: 1,
              minHeight: 56,
              px: { xs: 1, sm: 2 },
              pb: 0.375,
              pt: `calc(${HEADER_SAFE_TOP} + 3px)`,
              position: 'sticky',
              top: 0,
              transform: headerHidden ? 'translateY(-100%)' : 'translateY(0)',
              transition: 'transform 220ms ease',
              zIndex: 'var(--joy-zIndex-popup)',
              [viewportMedia.desktopNav]: { display: 'none' },
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
          >
            {renderLeadingAction()}
            {navBarSelector ? (
              <NavBarResourceSwitcher
                selector={navBarSelector}
                title={navbarTitle}
              />
            ) : navbarTitle ? (
              <Typography
                component='h1'
                level='title-md'
                sx={{
                  flex: 1,
                  fontWeight: 'lg',
                  minWidth: 0,
                  overflow: 'hidden',
                  // With no button before it, line up with the page content.
                  pl: showBack || showMenu ? 0 : 1,
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {navbarTitle}
              </Typography>
            ) : (
              <Box sx={{ flex: 1 }} />
            )}
            {/* The More page opens with both of these. */}
            {location.pathname !== '/more' && (
              <>
                <SyncStatusIndicator />
                <UserProfileAvatar />
              </>
            )}
            {!isDesktop && <PageActionsTarget />}
          </Sheet>

          <Drawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            anchor='left'
            size='sm'
            sx={{
              '--Drawer-horizontalSize': 'min(72vw, 248px)',
              [viewportMedia.desktopNav]: { display: 'none' },
              // iOS WebKit hides the panel on the next open if the blurred
              // backdrop is still fading out when the route view transition
              // snapshots the page, so drop the blur as soon as it closes.
              '@supports (-webkit-touch-callout: none)': {
                '&.MuiDrawer-hidden .MuiDrawer-backdrop': {
                  backdropFilter: 'none',
                },
              },
              '& .MuiDrawer-content': {
                bgcolor: 'background.body',
                display: 'flex',
                flexDirection: 'column',
                fontFamily: 'var(--joy-fontFamily-body)',
                overflow: 'hidden',
              },
            }}
          >
            <Box
              className='safe-area-x safe-area-bottom'
              sx={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                pt: 'calc(var(--safe-area-inset-top, 0px) + 4px)',
              }}
            >
              {navigation(true)}
            </Box>
          </Drawer>
        </>
      )}
    </>
  )
}

export default NavBar
