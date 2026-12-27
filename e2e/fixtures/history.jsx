import '../../src/i18n/config'
import '../../src/index.css'
import '../../src/utils/textSelection'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import { NavBarTitleProvider } from '../../src/contexts/NavBarTitleContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import { NotificationProvider } from '../../src/service/NotificationProvider'
import ActivitiesCard from '../../src/views/Chores/ActivitesCard'
import ChoreHistory from '../../src/views/History/ChoreHistory'
import UserActivities from '../../src/views/User/UserActivities'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnMount: false, retry: false, staleTime: Infinity },
  },
})
const chore = { id: 42, name: 'Water the plants', assignees: [], labelsV2: [] }
queryClient.setQueryData(['chore', '42'], { res: chore })
queryClient.setQueryData(['chores', true], { res: [chore] })
queryClient.setQueryData(['labels'], { res: [] })
queryClient.setQueryData(['userProfile', localStorage.getItem('token')], {
  id: 1,
})
queryClient.setQueryData(['allCircleMembers'], {
  res: [{ userId: 1, displayName: 'Alex' }],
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
                <Routes>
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
