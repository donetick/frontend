import './styles/safe-area.css'

import { Capacitor } from '@capacitor/core'
import { Box, Button, Snackbar, Typography, useColorScheme } from '@mui/joy'
import PropTypes from 'prop-types'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'

import MobileBottomNav from '@/views/components/MobileBottomNav'
import NavBar from '@/views/components/NavBar'

import {
  initialize as initializeAnalytics,
  installGlobalErrorHandlers,
} from './analytics'
import useAnalyticsIdentity from './analytics/useAnalyticsIdentity'
import { registerCapacitorListeners } from './CapacitorListener'
import GlobalQuickAdd from './components/GlobalQuickAdd'
import TaskRouteLayout from './components/TaskRouteLayout'
import TimezonePrompt from './components/TimezonePrompt'
import { viewportMedia } from './constants/responsive'
import { AppUpdateContext } from './contexts/AppUpdateContext'
import { AssistantProvider } from './contexts/AssistantContext'
import { ImpersonateUserProvider } from './contexts/ImpersonateUserContext'
import { KeyboardShortcutScopeProvider } from './contexts/KeyboardShortcutScopeContext'
import { NavBarTitleProvider } from './contexts/NavBarTitleContext'
import { PaywallProvider } from './contexts/PaywallContext'
import SSEProvider from './contexts/SSEContext'
import useAppBadgeSync from './hooks/useAppBadgeSync'
import { AuthProvider } from './hooks/useAuth.jsx'
import useLocalNotificationSync from './hooks/useLocalNotificationSync'
import useOnboardingGate from './hooks/useOnboardingGate'
import useStatusBar from './hooks/useStatusBar'
import { useSyncOnReconnect } from './hooks/useSyncOnReconnect'
import { useResource } from './queries/ResourceQueries'
import { GlobalSearchProvider } from './search/GlobalSearchContext'
import { recordRoute } from './service/DiagnosticsSession'
import { hasBasePath } from './utils/BasePath'
import NetworkBanner from './views/components/NetworkBanner'

const add = className => {
  document.getElementById('root').classList.add(className)
}

const remove = className => {
  document.getElementById('root').classList.remove(className)
}

const SERVICE_WORKER_UPDATE_INTERVAL_MS = 60 * 60 * 1000

/**
 * Registers and manages the PWA service worker. Keeping this in its own
 * component prevents the registration code from running in Capacitor.
 */
const WebServiceWorkerManager = ({ children }) => {
  const { t } = useTranslation()
  const [isUpdating, setIsUpdating] = useState(false)
  const [promptDismissed, setPromptDismissed] = useState(false)
  const [registration, setRegistration] = useState(null)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registeredServiceWorker) {
      setRegistration(registeredServiceWorker ?? null)
    },
    onRegisterError(error) {
      console.error('Service worker registration failed', error)
    },
  })

  useEffect(() => {
    if (!registration) return undefined

    const checkForUpdate = () => {
      if (
        !navigator.onLine ||
        document.visibilityState !== 'visible' ||
        registration.installing
      ) {
        return
      }

      registration.update().catch(error => {
        console.error('Service worker update check failed', error)
      })
    }

    const checkWhenVisible = () => {
      if (document.visibilityState === 'visible') checkForUpdate()
    }

    const intervalId = window.setInterval(
      checkForUpdate,
      SERVICE_WORKER_UPDATE_INTERVAL_MS,
    )
    window.addEventListener('online', checkForUpdate)
    document.addEventListener('visibilitychange', checkWhenVisible)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('online', checkForUpdate)
      document.removeEventListener('visibilitychange', checkWhenVisible)
    }
  }, [registration])

  const applyUpdate = async () => {
    if (isUpdating) return

    setIsUpdating(true)
    try {
      // With registerType: 'prompt', this asks the waiting worker to activate.
      // vite-plugin-pwa reloads the page once the new worker takes control.
      await updateServiceWorker(true)
    } catch (error) {
      console.error('Service worker update failed', error)
      setIsUpdating(false)
    }
  }

  return (
    <AppUpdateContext.Provider
      value={{ updateAvailable: needRefresh, isUpdating, applyUpdate }}
    >
      {children}
      <Snackbar
        anchorOrigin={{ horizontal: 'right', vertical: 'top' }}
        open={needRefresh && !promptDismissed}
        onClose={(_event, reason) => {
          if (reason === 'escapeKeyDown' && !isUpdating)
            setPromptDismissed(true)
        }}
        sx={{
          mt: 'env(safe-area-inset-top, 0px)',
          flexWrap: 'wrap',
        }}
        variant='solid'
      >
        <Typography level='body-md'>{t('newVersionAvailable')}</Typography>
        <Button
          color='neutral'
          disabled={isUpdating}
          onClick={() => setPromptDismissed(true)}
          size='small'
          variant='plain'
        >
          {t('close')}
        </Button>
        <Button
          color='secondary'
          loading={isUpdating}
          onClick={applyUpdate}
          size='small'
          sx={{ ml: 2 }}
        >
          {t('refresh')}
        </Button>
      </Snackbar>
    </AppUpdateContext.Provider>
  )
}

const AppUpdateProvider = ({ children }) =>
  Capacitor.isNativePlatform() || hasBasePath() ? (
    children
  ) : (
    <WebServiceWorkerManager>{children}</WebServiceWorkerManager>
  )

WebServiceWorkerManager.propTypes = { children: PropTypes.node }
AppUpdateProvider.propTypes = { children: PropTypes.node }

const AppContent = () => {
  const location = useLocation()
  useSyncOnReconnect()
  useAnalyticsIdentity()
  useAppBadgeSync()
  useLocalNotificationSync()

  // Every route renders through this Outlet, so one listener here gives crash
  // reports the trail that led to the failure.
  useEffect(() => {
    recordRoute(location.pathname)
  }, [location.pathname])

  // First-launch native users see the onboarding flow before anything else.
  const isRedirectingToOnboarding = useOnboardingGate()

  // Initialize status bar with theme-aware configuration
  useStatusBar()

  if (isRedirectingToOnboarding) return null

  return (
    <AppUpdateProvider>
      <div>
        <ImpersonateUserProvider>
          <TimezonePrompt />
          <NavBarTitleProvider>
            <AssistantProvider>
              <GlobalQuickAdd>
                <Box
                  sx={{
                    alignItems: 'stretch',
                    display: 'flex',
                    flexDirection: 'column',
                    width: '100%',
                    // Only force full viewport height on desktop, where the
                    // sidebar NavBar needs to span the full column height. On
                    // mobile the NavBar isn't a sidebar, so forcing 100dvh here
                    // just leaves blank space below short pages once you scroll.
                    [viewportMedia.desktopNav]: {
                      flexDirection: 'row',
                      minHeight: '100dvh',
                    },
                  }}
                >
                  <NavBar />
                  <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
                    <TaskRouteLayout />
                    <MobileBottomNav />
                  </Box>
                </Box>
              </GlobalQuickAdd>
            </AssistantProvider>
          </NavBarTitleProvider>
        </ImpersonateUserProvider>
      </div>
    </AppUpdateProvider>
  )
}

function App() {
  const resource = useResource()
  const { mode, systemMode } = useColorScheme()
  const navigate = useNavigate()

  // startOpenReplay()

  const setThemeClass = useCallback(() => {
    const value = JSON.parse(localStorage.getItem('themeMode')) || mode

    if (value === 'system') {
      if (systemMode === 'dark') {
        return add('dark')
      }
      return remove('dark')
    }

    if (value === 'dark') {
      return add('dark')
    }

    return remove('dark')
  }, [mode, systemMode])

  useEffect(() => {
    setThemeClass()
  }, [setThemeClass])

  useEffect(() => {
    registerCapacitorListeners(navigate)
  }, [navigate])

  useEffect(() => {
    initializeAnalytics()
    installGlobalErrorHandlers()
  }, [])

  return (
    <div>
      <NetworkBanner />

      <AuthProvider>
        <SSEProvider>
          <GlobalSearchProvider>
            <KeyboardShortcutScopeProvider>
              <PaywallProvider>
                <AppContent />
              </PaywallProvider>
            </KeyboardShortcutScopeProvider>
          </GlobalSearchProvider>
        </SSEProvider>
      </AuthProvider>
    </div>
  )
}

export default App
