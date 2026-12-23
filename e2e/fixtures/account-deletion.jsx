import '../../src/i18n/config'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import UserDeletionModal from '../../src/views/Modals/Inputs/UserDeletionModal'

const provider = Number(
  new URLSearchParams(window.location.search).get('provider'),
)

createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={new QueryClient()}>
    <LocalizationProvider>
      <ThemeContext>
        <MemoryRouter>
          <KeyboardShortcutScopeProvider>
            <UserDeletionModal
              isOpen
              onClose={() => {}}
              userProfile={{ email: 'sam@example.com', provider }}
            />
          </KeyboardShortcutScopeProvider>
        </MemoryRouter>
      </ThemeContext>
    </LocalizationProvider>
  </QueryClientProvider>,
)
