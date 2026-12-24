import '../../i18n/config'
import '../../index.css'

import { Capacitor } from '@capacitor/core'
import { Box, Button, Typography } from '@mui/joy'
import { Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

import { LocalizationProvider } from '../../contexts/LocalizationContext'
import QueryContext from '../../contexts/QueryContext'
import ThemeContext from '../../contexts/ThemeContext'
import { AuthProvider } from '../../hooks/useAuth'
import { NotificationProvider } from '../../service/NotificationProvider'
import { offlineDB } from '../../utils/OfflineDB'
import LoginView from '../../views/Authorization/LoginView'
import SignupView from '../../views/Authorization/Signup'
import JoinCircleView from '../../views/Circles/JoinCircle'
import BridgeIntroView from '../../views/Onboarding/BridgeIntroView'
import CircleInviteView from '../../views/Onboarding/CircleInviteView'
import CircleSetupView from '../../views/Onboarding/CircleSetupView'
import CircleWaitingView from '../../views/Onboarding/CircleWaitingView'
import GetStartedView from '../../views/Onboarding/GetStartedView'
import HeardAboutView from '../../views/Onboarding/HeardAboutView'
import OnboardingView from '../../views/Onboarding/OnboardingView'
import StarterTasksView from '../../views/Onboarding/StarterTasksView'
import WorkspaceReadyView from '../../views/Onboarding/WorkspaceReadyView'

// Tells the frame around the preview where tapping through has led.
const ReportLocation = () => {
  const { pathname } = useLocation()
  useEffect(() => {
    window.parent.postMessage(
      { type: 'onboarding-preview', pathname },
      window.location.origin,
    )
  }, [pathname])
  return null
}

const OutsideFlow = () => {
  const { pathname } = useLocation()
  return (
    <Box
      sx={{
        minHeight: '100dvh',
        display: 'grid',
        placeContent: 'center',
        justifyItems: 'center',
        gap: 1,
        p: 3,
        textAlign: 'center',
      }}
    >
      <Typography level='title-lg'>End of onboarding</Typography>
      <Typography level='body-sm'>The app would open {pathname}</Typography>
      <Button
        variant='soft'
        sx={{ mt: 1 }}
        onClick={() => window.location.reload()}
      >
        Start this screen again
      </Button>
    </Box>
  )
}

export const renderPreview = async ({ options, screen }) => {
  // Opened before posing as a phone, which would make it look for SQLite.
  await offlineDB.init()
  const isPhone = options.device === 'phone'
  Capacitor.isNativePlatform = () => isPhone
  document.documentElement.classList.toggle('dark', options.theme === 'dark')

  // Same nesting as Contexts.jsx, without what needs a live session.
  createRoot(document.getElementById('root')).render(
    <Suspense fallback={null}>
      <LocalizationProvider>
        <ThemeContext>
          <QueryContext>
            <NotificationProvider>
              <MemoryRouter
                initialEntries={[
                  { pathname: screen.path, state: screen.state },
                ]}
              >
                <AuthProvider>
                  <ReportLocation />
                  <Routes>
                    <Route path='/onboarding' element={<OnboardingView />} />
                    <Route path='/circle/join' element={<JoinCircleView />} />
                    <Route path='/get-started' element={<GetStartedView />} />
                    <Route path='/signup' element={<SignupView />} />
                    <Route path='/login' element={<LoginView />} />
                    <Route path='/heard-about' element={<HeardAboutView />} />
                    <Route path='/circle-setup' element={<CircleSetupView />} />
                    <Route
                      path='/circle-waiting'
                      element={<CircleWaitingView />}
                    />
                    <Route
                      path='/starter'
                      element={<StarterTasksView startAt={screen.starter} />}
                    />
                    <Route
                      path='/circle-invite'
                      element={<CircleInviteView />}
                    />
                    <Route path='/bridge-intro' element={<BridgeIntroView />} />
                    <Route path='/ready' element={<WorkspaceReadyView />} />
                    <Route path='*' element={<OutsideFlow />} />
                  </Routes>
                </AuthProvider>
              </MemoryRouter>
            </NotificationProvider>
          </QueryContext>
        </ThemeContext>
      </LocalizationProvider>
    </Suspense>,
  )
}
