import '../../src/i18n/config'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import { PaywallProvider } from '../../src/contexts/PaywallContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import { localAIService } from '../../src/service/LocalAIService'
import { NotificationProvider } from '../../src/service/NotificationProvider'
import TaskInput from '../../src/views/components/AddTaskModal'

const params = new URLSearchParams(window.location.search)

// The device's model answers when the test says so.
localAIService.plainChat = () =>
  new Promise((resolve, reject) => {
    window.answerPhoto = task => resolve(JSON.stringify(task))
    window.failPhoto = () => reject(new Error('Model failed'))
  })

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnMount: false, retry: false, staleTime: Infinity },
  },
})
const user = {
  displayName: 'Sam',
  expiration: params.get('plan') === 'free' ? null : '2099-01-01T00:00:00Z',
  id: 1,
  userId: 1,
}
queryClient.setQueryData(['userProfile', localStorage.getItem('token')], user)
queryClient.setQueryData(['allCircleMembers'], { res: [user] })
queryClient.setQueryData(['labels'], [])
queryClient.setQueryData(['projects'], [])

createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <LocalizationProvider>
      <ThemeContext>
        <MemoryRouter>
          <NotificationProvider>
            <PaywallProvider>
              <KeyboardShortcutScopeProvider>
                <TaskInput
                  isModalOpen
                  onChoreUpdate={() => {}}
                  onClose={() => {}}
                />
              </KeyboardShortcutScopeProvider>
            </PaywallProvider>
          </NotificationProvider>
        </MemoryRouter>
      </ThemeContext>
    </LocalizationProvider>
  </QueryClientProvider>,
)
