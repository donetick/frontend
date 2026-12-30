import '../../src/i18n/config'
import '../../src/index.css'
import '../../src/utils/textSelection'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import {
  NavBarTitleProvider,
  useNavBarTitleContext,
} from '../../src/contexts/NavBarTitleContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import { usePageHeaderConfig } from '../../src/hooks/usePageHeaderConfig'
import { useResponsiveQuery } from '../../src/hooks/useResponsiveQuery'
import { NotificationProvider } from '../../src/service/NotificationProvider'
import ActivitiesCard from '../../src/views/Chores/ActivitesCard'
import ChoreHistory from '../../src/views/History/ChoreHistory'
import UserActivities from '../../src/views/User/UserActivities'
import UserPoints from '../../src/views/User/UserPoints'

function MobileHeader() {
  const { getPageActionsTargetRef } = useNavBarTitleContext()
  const { title } = usePageHeaderConfig()
  const desktop = useResponsiveQuery('desktopNav')
  return !desktop && title ? (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 16px',
      }}
    >
      <h1 style={{ fontWeight: 650, fontSize: 17, margin: 0 }}>{title}</h1>
      <div ref={getPageActionsTargetRef('mobile')} />
    </header>
  ) : null
}
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnMount: false, retry: false, staleTime: Infinity },
  },
})
const chore = { id: 42, name: 'Water the plants', assignees: [], labelsV2: [] }
queryClient.setQueryData(['chore', '42'], { res: chore })
queryClient.setQueryData(['chores', true], {
  res: [
    chore,
    { id: 43, name: 'Empty the dishwasher' },
    { id: 44, name: 'Walk the dog' },
    { id: 45, name: 'Clean the kitchen' },
    { id: 46, name: 'Take out recycling' },
  ],
})
queryClient.setQueryData(['labels'], [])
queryClient.setQueryData(['userProfile', localStorage.getItem('token')], {
  id: 1,
  circleID: 9,
})
queryClient.setQueryData(['allCircleMembers'], {
  res: [
    {
      userId: 1,
      displayName: 'Alex',
      circleId: 9,
      points: 62,
      pointsRedeemed: 20,
      role: new URLSearchParams(location.search).get('role') || 'member',
    },
    {
      userId: 2,
      displayName: 'Sam',
      points: 30,
      pointsRedeemed: 3,
      circleId: 9,
    },
    { userId: 3, displayName: 'Maya', points: 14, circleId: 9 },
  ],
})

const path =
  new URLSearchParams(location.search).get('path') || '/chores/42/history'
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <LocalizationProvider>
      <ThemeContext>
        <MemoryRouter initialEntries={[path]}>
          <NotificationProvider>
            <KeyboardShortcutScopeProvider>
              <NavBarTitleProvider>
                <MobileHeader />
                <Routes>
                  <Route path='/points' element={<UserPoints />} />
                  <Route
                    path='/chores/:choreId/history'
                    element={<ChoreHistory />}
                  />
                  <Route path='/activities' element={<UserActivities />} />
                  <Route path='/card' element={<ActivitiesCard />} />
                </Routes>
              </NavBarTitleProvider>
            </KeyboardShortcutScopeProvider>
          </NotificationProvider>
        </MemoryRouter>
      </ThemeContext>
    </LocalizationProvider>
  </QueryClientProvider>,
)
