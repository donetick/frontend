import '../../src/i18n/config'
import '../../src/index.css'
import '../../src/utils/textSelection'

import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Link, RouterProvider } from 'react-router-dom'

import AppModal from '../../src/components/common/AppModal'
import ShortcutTips from '../../src/components/ShortcutTips'
import TaskRouteLayout from '../../src/components/TaskRouteLayout'
import UndoShortcut from '../../src/components/UndoShortcut'
import { KeyboardShortcutScopeProvider } from '../../src/contexts/KeyboardShortcutScopeContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import { NavBarTitleProvider } from '../../src/contexts/NavBarTitleContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import {
  NotificationProvider,
  useNotification,
} from '../../src/service/NotificationProvider'
import TaskActionBar from '../../src/views/ChoreEdit/detail/TaskActionBar'
import { useKeyboardShortcuts } from '../../src/views/Chores/hooks/useKeyboardShortcuts'
import ConfirmationModal from '../../src/views/Modals/Inputs/ConfirmationModal'

const List = () => {
  const [selections, setSelections] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [selected, setSelected] = useState(new Set())
  const [isDeleting, setIsDeleting] = useState(false)
  const [log, setLog] = useState('')
  const { showSuccess, showUndo } = useNotification()
  useKeyboardShortcuts({
    choreSections: [],
    filteredChores: [],
    handlers: {
      onBulkDelete: () => setIsDeleting(true),
      onClearSelection: () => setSelected(new Set()),
      onCloseSearch: () => setSearchTerm(''),
      onEnableMultiSelectAndSelectAll: () => setSelections(count => count + 1),
    },
    isMultiSelectMode: selected.size > 0,
    openChoreSections: {},
    searchFilter: 'All',
    searchTerm,
    selectedChores: selected,
  })
  return (
    <main>
      <h1>List heading</h1>
      <output data-testid='selections'>{selections}</output>
      <output data-testid='log'>{log}</output>
      <input
        aria-label='Search'
        value={searchTerm}
        onChange={event => setSearchTerm(event.target.value)}
      />
      <button onClick={() => setSelected(new Set([1]))}>Select a task</button>
      <button
        onClick={() =>
          showSuccess({
            message: 'Task done',
            undoAction: () => {
              setLog(text => `${text}undone `)
              showUndo({ title: 'Task is back' })
            },
          })
        }
      >
        Finish a task
      </button>
      <Link to='/chores/1'>Open task</Link>
      <ConfirmationModal
        config={{
          cancelText: 'Cancel',
          color: 'danger',
          confirmText: 'Delete',
          isOpen: isDeleting,
          message: 'Delete it?',
          onClose: confirmed => {
            setIsDeleting(false)
            setLog(confirmed ? 'deleted' : 'kept')
          },
          title: 'Delete task',
        }}
      />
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

window.history.replaceState(null, '', '/chores?project=12')
const router = createBrowserRouter([
  {
    element: <TaskRouteLayout />,
    children: [
      { path: '/chores', element: <List /> },
      { path: '/chores/:choreId', element: <Task /> },
    ],
  },
])

createRoot(document.getElementById('root')).render(
  <LocalizationProvider>
    <ThemeContext>
      <NotificationProvider>
        <KeyboardShortcutScopeProvider>
          <NavBarTitleProvider>
            <RouterProvider router={router} />
            <ShortcutTips />
            <UndoShortcut />
          </NavBarTitleProvider>
        </KeyboardShortcutScopeProvider>
      </NotificationProvider>
    </ThemeContext>
  </LocalizationProvider>,
)
