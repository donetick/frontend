import '../../src/i18n/config'
import '../../src/index.css'

import { createRoot } from 'react-dom/client'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'

import ThemeContext from '../../src/contexts/ThemeContext'
import {
  NotificationProvider,
  useNotification,
} from '../../src/service/NotificationProvider'
import ActionBar from '../../src/views/ChoreEdit/detail/ActionBar'
import MobileBottomNav from '../../src/views/components/MobileBottomNav'
import CaptureBar from '../../src/views/Home/components/CaptureBar'

const Fixture = () => {
  const { showSuccess, showUndo } = useNotification()
  return (
    <>
      <button
        onClick={() =>
          showSuccess({
            message: 'Task completed',
            undoAction: () => showUndo('Task restored'),
          })
        }
      >
        Complete
      </button>
      <Link to='/home'>Open home</Link>
      <Link to='/chores/1'>Task</Link>
      <Routes>
        <Route path='/more' element={<div />} />
        <Route path='/home' element={<CaptureBar onCapture={() => {}} />} />
        <Route
          path='/chores/1'
          element={
            <ActionBar>
              <button>Save task</button>
            </ActionBar>
          }
        />
      </Routes>
      <MobileBottomNav />
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <LocalizationProvider>
    <ThemeContext>
      <NotificationProvider>
        <MemoryRouter initialEntries={['/more']}>
          <Fixture />
        </MemoryRouter>
      </NotificationProvider>
    </ThemeContext>
  </LocalizationProvider>,
)
