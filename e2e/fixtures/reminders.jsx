import '../../src/i18n/config'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import { PaywallProvider } from '../../src/contexts/PaywallContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import { NotificationProvider } from '../../src/service/NotificationProvider'
import RemindersSheet from '../../src/views/ChoreEdit/detail/sheets/RemindersSheet'

const params = new URLSearchParams(window.location.search)

// No backend: the plan is already here.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnMount: false, retry: false, staleTime: Infinity },
  },
})
queryClient.setQueryData(['userProfile', localStorage.getItem('token')], {
  id: 1,
  expiration: params.get('plan') === 'free' ? null : '2099-01-01T00:00:00Z',
})

const App = () => {
  const [saved, setSaved] = useState(null)
  return (
    <main>
      <output data-testid='saved'>
        {saved && JSON.stringify(saved.notificationMetadata.templates)}
      </output>
      <RemindersSheet
        task={{
          nextDueDate: new Date(params.get('due') ?? '2030-01-03T18:00:00'),
          notificationMetadata: {
            templates: JSON.parse(params.get('templates') ?? '[]'),
          },
        }}
        onClose={() => {}}
        onSave={setSaved}
      />
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <LocalizationProvider>
      <ThemeContext>
        <MemoryRouter>
          <NotificationProvider>
            <PaywallProvider>
              <App />
            </PaywallProvider>
          </NotificationProvider>
        </MemoryRouter>
      </ThemeContext>
    </LocalizationProvider>
  </QueryClientProvider>,
)
