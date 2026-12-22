import '../../src/i18n/config'
import '../../src/index.css'
import '../../src/utils/textSelection'

import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'

import AppModal from '../../src/components/common/AppModal'
import TaskRouteLayout from '../../src/components/TaskRouteLayout'
import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import { NavBarTitleProvider } from '../../src/contexts/NavBarTitleContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import TaskActionBar from '../../src/views/ChoreEdit/detail/TaskActionBar'
import { useKeyboardShortcuts } from '../../src/views/Chores/hooks/useKeyboardShortcuts'

const List = () => {
  const [selections, setSelections] = useState(0)
  useKeyboardShortcuts({
    choreSections: [],
    filteredChores: [],
    handlers: {
      onEnableMultiSelectAndSelectAll: () => setSelections(count => count + 1),
    },
    isMultiSelectMode: false,
    openChoreSections: {},
    searchFilter: 'All',
    searchTerm: '',
    selectedChores: new Set(),
  })
  return (
    <main>
      <h1>List heading</h1>
      <output data-testid='selections'>{selections}</output>
      <Link to='/chores/1'>Open task</Link>
    </main>
  )
}

const Task = () => {
  const [completions, setCompletions] = useState(0)
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  return (
    <article style={{ display: 'flex', flexDirection: 'column', padding: 24 }}>
      <h2 contentEditable='plaintext-only' suppressContentEditableWarning>
        Task title
      </h2>
      <p className='select-text'>Task body</p>
      <p>Due today</p>
      <input aria-label='Note' defaultValue='Typed note' />
      <output data-testid='completions'>{completions}</output>
      <button onClick={() => setIsSheetOpen(true)}>Open sheet</button>
      <AppModal
        open={isSheetOpen}
        title='When'
        onClose={() => setIsSheetOpen(false)}
      >
        Sheet
      </AppModal>
      <TaskActionBar
        canSkip
        chore={{ isActive: true, status: 0 }}
        permissions={{ complete: true }}
        onComplete={() => setCompletions(count => count + 1)}
      />
    </article>
  )
}

const router = createMemoryRouter(
  [
    {
      element: <TaskRouteLayout />,
      children: [
        { path: '/chores', element: <List /> },
        { path: '/chores/:choreId', element: <Task /> },
      ],
    },
  ],
  { initialEntries: ['/chores'] },
)

createRoot(document.getElementById('root')).render(
  <LocalizationProvider>
    <ThemeContext>
      <KeyboardShortcutScopeProvider>
        <NavBarTitleProvider>
          <RouterProvider router={router} />
        </NavBarTitleProvider>
      </KeyboardShortcutScopeProvider>
    </ThemeContext>
  </LocalizationProvider>,
)
