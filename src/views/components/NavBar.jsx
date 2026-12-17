import { Capacitor } from '@capacitor/core'
import {
  Archive,
  AutoAwesome,
  ArrowBack,
  Checklist,
  FilterAlt,
  FolderOpen,
  History,
  ListAlt,
  Logout,
  MenuOpenRounded,
  MenuRounded,
  ReportProblem,
  SearchRounded,
  SettingsOutlined,
  SpaceDashboard,
  Toll,
  Widgets,
} from '@mui/icons-material'
import {
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemDecorator,
  Sheet,
  Tooltip,
  Typography,
} from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import DoneTickLogo from '../../assets/logo.svg'
import UserProfileAvatar from '../../components/UserProfileAvatar'
import { viewportMedia } from '../../constants/responsive'
import { useNavBarTitleContext } from '../../contexts/NavBarTitleContext'
import { usePageHeaderConfig } from '../../hooks/usePageHeaderConfig'
import { useResponsiveQuery } from '../../hooks/useResponsiveQuery'
import { useScrollDirection } from '../../hooks/useScrollDirection'
import { useAssistant } from '../../contexts/AssistantContext'
import { useGlobalSearch } from '../../search/GlobalSearchContext'
import { apiClient } from '../../utils/ApiClient'
import ErrorReportModal from '../Modals/ErrorReportModal'
import NavBarLink from './NavBarLink'
import NavBarResourceSwitcher from './NavBarResourceSwitcher'
import { OPEN_NAVIGATION_DRAWER_EVENT } from './navigationEvents'
import SyncStatusIndicator from './SyncStatusIndicator'

const COMPACT_NAV_WIDTH = 60
const EXPANDED_NAV_WIDTH = 232
const PUBLIC_PAGES = ['/landing', '/privacy', '/terms']
// Entry points of the app: there is no parent to go back to from here.
const ROOT_PAGES = ['/', '/home', '/chores']
const SHELL_FREE_PAGES = [
  '/signup',
  '/login',
  '/auth/oauth2',
  '/forgot-password',
  '/password/update',
  '/login/settings',
  '/welcome',
  '/onboarding',
  '/get-started',
  '/ready',
  '/circle/join',
]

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
  const { enabled: assistantEnabled, openAssistant } = useAssistant()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [bugReportOpen, setBugReportOpen] = useState(false)
  const [desktopExpanded, setDesktopExpanded] = useState(
    () => window.localStorage.getItem('desktopNavExpanded') === 'true',
  )
  const isMobile = useResponsiveQuery('mobile')
  const isDesktop = useResponsiveQuery('desktopNav')
  const headerHidden = useScrollDirection({ enabled: !isDesktop })
  const mobileHeaderRef = useRef(null)

  useEffect(() => {
    const handleOpenDrawer = () => setDrawerOpen(true)
    window.addEventListener(OPEN_NAVIGATION_DRAWER_EVENT, handleOpenDrawer)
    return () =>
      window.removeEventListener(OPEN_NAVIGATION_DRAWER_EVENT, handleOpenDrawer)
  }, [])

  // Share the visible header height with sticky content below the navigation.
  useEffect(() => {
    const header = mobileHeaderRef.current
    const style = document.documentElement.style
    const update = () => {
      style.setProperty(
        '--app-header-offset',
        header && !isDesktop && !headerHidden
          ? `${header.getBoundingClientRect().height}px`
          : '0px',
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

  const links = [
    {
      label: t('navigation.search'),
      icon: <SearchRounded />,
      onClick: () => openSearch(),
    },
    ...(assistantEnabled
      ? [
          {
            label: t('assistant.open'),
            icon: <AutoAwesome />,
            onClick: () => openAssistant(),
          },
        ]
      : []),
    {
      to: '/home',
      label: t('navigation.home'),
      icon: <SpaceDashboard />,
      exact: true,
    },
    {
      to: '/chores',
      label: t('navigation.allTasks'),
      icon: <Checklist />,
    },
    {
      to: '/archived',
      label: t('navigation.archived'),
      icon: <Archive />,
    },
    {
      to: '/things',
      label: t('navigation.things'),
      icon: <Widgets />,
    },
    {
      to: '/labels',
      label: t('navigation.labels'),
      icon: <ListAlt />,
    },
    {
      to: '/projects',
      label: t('navigation.projects'),
      icon: <FolderOpen />,
    },
    {
      to: '/filters',
      label: t('navigation.filters'),
      icon: <FilterAlt />,
    },
    {
      to: '/activities',
      label: t('navigation.activities'),
      icon: <History />,
    },
    {
      to: '/points',
      label: t('navigation.points'),
      icon: <Toll />,
    },
    {
      to: '/settings',
      label: t('navigation.settings'),
      icon: <SettingsOutlined />,
    },
  ]

  const isNative = Capacitor.isNativePlatform()
  // A filtered /chores view is reached from somewhere else, so it is a child
  // page even though its path is a root one.
  const isRootPage =
    ROOT_PAGES.includes(location.pathname) && !searchParams.get('filterId')
  const showBack = !isRootPage
  // Back replaces the menu rather than joining it. A root page has nothing to
  // go back to, so it shows the menu instead -- except on a native phone,
  // where the bottom nav's "More" already opens the same drawer.
  const showMenu = !showBack && !(isNative && isMobile)

  const navigateBack = () => {
    // Keep the native shortcut out of a filtered task list back to home.
    if (location.pathname === '/chores') {
      navigate('/')
      return
    }
    // react-router tracks the entry index; 0 means this is the first entry of
    // the session (deep link, PWA cold start), where going back would leave
    // the app, so fall back to the task list instead.
    if (window.history.state?.idx > 0) navigate(-1)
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
      {links.map((link, index) => (
        <Box key={link.to || link.label} sx={{ width: '100%' }}>
          {index === (assistantEnabled ? 4 : 3) && <Divider sx={{ my: 1 }} />}
          <NavBarLink compact={compact} link={link} />
        </Box>
      ))}
    </List>
  )

  const footer = (compact = false, showAccountRow = true) => (
    <Box
      sx={{
        borderTop: '1px solid',
        borderColor: 'divider',
        p: compact ? 0.5 : 1,
      }}
    >
      {showAccountRow && (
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
              compact
                ? t('navigation.profile', { defaultValue: 'Profile' })
                : ''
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
      )}
      <List size='sm' sx={{ gap: 0.25, p: 0 }}>
        <Tooltip
          title={compact ? t('navigation.reportBug') : ''}
          placement='right'
        >
          <ListItemButton
            aria-label={t('navigation.reportBug')}
            onClick={() => {
              setDrawerOpen(false)
              setBugReportOpen(true)
            }}
            sx={{
              borderRadius: 'md',
              gap: compact ? 0 : undefined,
              justifyContent: compact ? 'center' : 'flex-start',
              minHeight: 48,
              mx: compact ? 'auto' : 0,
              px: compact ? 0 : 1.5,
              width: compact ? 48 : '100%',
            }}
          >
            <ListItemDecorator
              sx={
                compact
                  ? { marginInlineEnd: '0 !important', minInlineSize: 0 }
                  : undefined
              }
            >
              <ReportProblem />
            </ListItemDecorator>
            {!compact && (
              <Typography level='body-sm' sx={{ fontWeight: 400 }}>
                {t('navigation.reportBug')}
              </Typography>
            )}
          </ListItemButton>
        </Tooltip>
        <Tooltip title={compact ? t('logout') : ''} placement='right'>
          <ListItemButton
            aria-label={t('logout')}
            onClick={() => apiClient.handleLogout()}
            sx={{
              borderRadius: 'md',
              gap: compact ? 0 : undefined,
              justifyContent: compact ? 'center' : 'flex-start',
              minHeight: 48,
              mx: compact ? 'auto' : 0,
              px: compact ? 0 : 1.5,
              width: compact ? 48 : '100%',
            }}
          >
            <ListItemDecorator
              sx={
                compact
                  ? { marginInlineEnd: '0 !important', minInlineSize: 0 }
                  : undefined
              }
            >
              <Logout />
            </ListItemDecorator>
            {!compact && (
              <Typography level='body-sm' sx={{ fontWeight: 400 }}>
                {t('logout')}
              </Typography>
            )}
          </ListItemButton>
        </Tooltip>
      </List>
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
              pt:
                Capacitor.getPlatform() === 'android'
                  ? 'calc(var(--safe-area-inset-top, 0px) + 3px)'
                  : 0.375,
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
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {navbarTitle}
              </Typography>
            ) : (
              <Box sx={{ flex: 1 }} />
            )}
            {assistantEnabled && (
              <IconButton
                size='md'
                variant='plain'
                onClick={() => openAssistant()}
                aria-label={t('assistant.open')}
                title={t('assistant.open')}
                sx={{ borderRadius: 'md', minHeight: 44, minWidth: 44 }}
              >
                <AutoAwesome />
              </IconButton>
            )}
            <SyncStatusIndicator />
            <UserProfileAvatar />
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
              className='safe-area-x'
              sx={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                pt: 'calc(var(--safe-area-inset-top, 0px) + 4px)',
              }}
            >
              {navigation(true)}
            </Box>
            <Box className='safe-area-x safe-area-bottom'>
              {footer(false, false)}
            </Box>
          </Drawer>
        </>
      )}

      <ErrorReportModal
        open={bugReportOpen}
        onClose={() => setBugReportOpen(false)}
      />
    </>
  )
}

export default NavBar
