import '../../src/i18n/config'
import '../../src/index.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useLocation } from 'react-router-dom'

import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import {
  GlobalSearchProvider,
  useGlobalSearch,
} from '../../src/search/GlobalSearchContext'
import GlobalSearchPage from '../../src/search/GlobalSearchPage'
import { offlineDB } from '../../src/utils/OfflineDB'

const client = new QueryClient()
localStorage.setItem('token', 'fixture')
client.setQueryData(['userProfile', 'fixture'], { id: 1, displayName: 'Alex' })
client.setQueryData(['allCircleMembers'], {
  res: [
    { userId: 1, displayName: 'Alex' },
    { userId: 2, displayName: 'Sam' },
  ],
})
client.setQueryData(
  ['projects'],
  [
    { id: 10, name: 'Kitchen' },
    { id: 11, name: 'Home' },
  ],
)
client.setQueryData(['chores', false], {
  res: [
    'Wipe counters',
    'Mop floor',
    'Take out recycling',
    'Clean fridge',
    'Unload dishwasher',
    'Clean oven',
    'Empty compost',
    'Wash dish towels',
    'Check pantry',
  ].map((name, i) => ({
    id: i + 1,
    name,
    isActive: true,
    projectId: 10,
    assignedTo: 2,
    assignees: [{ userId: 2 }],
  })),
})
client.setQueryData(['choresHistory'], {
  res: [
    {
      id: 1,
      choreId: 4,
      completedBy: 1,
      performedAt: '2026-12-12T10:00:00Z',
      notes:
        'Cleared out both drawers and wiped down the shelves. Buy more baking soda next time.',
    },
  ],
})
window.searchLoads = 0
offlineDB.getChores = async () => {
  window.searchLoads++
  return [{ id: 10, name: 'Replace filter', projectId: 11, isActive: false }]
}
offlineDB.getHistoryByDays = async () => []
offlineDB.getKV = async () => null

function App() {
  const { pathname, search, state } = useLocation()
  const { openSearch } = useGlobalSearch()
  if (pathname === '/search') return <GlobalSearchPage />
  return (
    <>
      <button onClick={() => openSearch()}>Search</button>
      <button
        onClick={() =>
          client.setQueryData(['userProfile', 'fixture'], { id: 3 })
        }
      >
        Switch account
      </button>
      <output>
        {pathname}
        {search} {state?.newTaskText}
      </output>
    </>
  )
}
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LocalizationProvider>
      <ThemeContext>
        <BrowserRouter>
          <QueryClientProvider client={client}>
            <KeyboardShortcutScopeProvider>
              <GlobalSearchProvider>
                <App />
              </GlobalSearchProvider>
            </KeyboardShortcutScopeProvider>
          </QueryClientProvider>
        </BrowserRouter>
      </ThemeContext>
    </LocalizationProvider>
  </React.StrictMode>,
)
