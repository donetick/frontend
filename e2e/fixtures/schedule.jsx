import '../../src/i18n/config'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import { PaywallProvider } from '../../src/contexts/PaywallContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import { NotificationProvider } from '../../src/service/NotificationProvider'
import TaskSheets from '../../src/views/ChoreEdit/detail/TaskSheets'

const params = new URLSearchParams(window.location.search)

const THINGS = [
  { id: 1, name: 'Dishwasher loads', state: '12', type: 'number' },
  { id: 2, name: 'Vacation mode', state: 'false', type: 'boolean' },
  { id: 3, name: 'Washing machine', state: 'running', type: 'text' },
]

// No backend: the plan is already here, and Things are all there is to ask for.
const things = params.get('things') === 'none' ? [] : THINGS
const realFetch = window.fetch
window.fetch = async (input, options) =>
  String(input?.url ?? input).endsWith('/things')
    ? new Response(JSON.stringify({ res: things }))
    : realFetch(input, options)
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
  const [task, setTask] = useState({
    assignees: [],
    frequency: 1,
    frequencyMetadata: {},
    frequencyType: 'once',
    nextDueDate: null,
    ...JSON.parse(params.get('task') ?? '{}'),
  })
  const [sheet, setSheet] = useState(params.get('sheet') ?? 'when')
  const [saved, setSaved] = useState(null)
  return (
    <main>
      <button onClick={() => setSheet('when')}>When</button>
      <button onClick={() => setSheet('repeat')}>Repeat</button>
      <output data-testid='saved'>{saved && JSON.stringify(saved)}</output>
      <TaskSheets
        currentUserId={1}
        performers={[]}
        projects={[]}
        sheet={sheet}
        task={task}
        onClose={() => setSheet(null)}
        onSave={fields => {
          setSaved(fields)
          setTask(current => ({ ...current, ...fields }))
        }}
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
