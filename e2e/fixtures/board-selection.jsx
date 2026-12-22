import '../../src/i18n/config'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import moment from 'moment'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'

import { ImpersonateUserProvider } from '../../src/contexts/ImpersonateUserContext'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import { NotificationProvider } from '../../src/service/NotificationProvider'
import ChoreListView from '../../src/views/Chores/ChoreListView'
import ChoreWeek from '../../src/views/Chores/components/ChoreWeek'
import { useMultiSelect } from '../../src/views/Chores/hooks/useMultiSelect'
import ProjectBoard from '../../src/views/Projects/projectLayout/ProjectBoard'

const view = new URLSearchParams(window.location.search).get('view')
const PROJECT_ID = 7
const SECTIONS = ['Todo', 'Doing', 'Later'].map((name, index) => ({
  id: index + 1,
  name,
}))
const weekStart = moment().startOf('week').hour(12)

// Two tasks a section and two a day: 1-2, 3-4, 5-6.
const CHORES = [1, 2, 3, 4, 5, 6].map(id => {
  const group = Math.floor((id - 1) / 2)
  return {
    id,
    name: `Task ${id}`,
    assignedTo: 1,
    assignees: [{ userId: 1 }],
    boardPosition: id,
    createdBy: 1,
    frequencyType: 'once',
    isActive: true,
    labelsV2: [],
    nextDueDate: moment(weekStart).add(group, 'days').toISOString(),
    priority: 0,
    projectId: PROJECT_ID,
    sectionId: SECTIONS[group].id,
    status: 0,
    subTasks: [],
  }
})

// No backend: everything the views read is already here.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnMount: false, retry: false, staleTime: Infinity },
  },
})
queryClient.setQueryData(['projectSections', PROJECT_ID], SECTIONS)
queryClient.setQueryData(['projects'], [])
queryClient.setQueryData(['chores', true], { res: [] })
queryClient.setQueryData(['allCircleMembers'], { res: [] })
queryClient.setQueryData(['userProfile', localStorage.getItem('token')], {
  id: 1,
})

const App = () => {
  const { pathname } = useLocation()
  const [actions, setActions] = useState([])
  const {
    enterMultiSelectWithChore,
    isMultiSelectMode,
    openBulkMenu,
    selectChoreByClick,
    selectedChores,
    toggleChoreSelection,
    toggleSectionSelection,
  } = useMultiSelect()
  const shared = {
    handleChoreAction: action => setActions(all => [...all, action]),
    isMultiSelectMode,
    onOpenBulkMenu: openBulkMenu,
    selectedChores,
    toggleChoreSelection,
  }
  return (
    <main>
      <output data-testid='path'>{pathname}</output>
      <output data-testid='actions'>{actions.join()}</output>
      <output data-testid='selected'>
        {[...selectedChores].sort().join()}
      </output>
      {view === 'week' ? (
        <ChoreWeek
          {...shared}
          chores={CHORES}
          onModifierClickChore={selectChoreByClick}
          onSelectDate={() => {}}
          renderTasks={(dayChores, rangeChores) => (
            <ChoreListView
              {...shared}
              chores={dayChores}
              onLongPressChore={enterMultiSelectWithChore}
              onModifierClickChore={(id, isRange) =>
                selectChoreByClick(id, isRange, rangeChores)
              }
              viewMode='compact'
            />
          )}
          selectedDate={weekStart.toDate()}
        />
      ) : (
        <ProjectBoard
          {...shared}
          chores={CHORES}
          displayMode={view}
          onModifierClickChore={selectChoreByClick}
          projectId={PROJECT_ID}
          toggleSectionSelection={toggleSectionSelection}
        />
      )}
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queryClient}>
    <MemoryRouter>
      <LocalizationProvider>
        <ThemeContext>
          <NotificationProvider>
            <ImpersonateUserProvider>
              <App />
            </ImpersonateUserProvider>
          </NotificationProvider>
        </ThemeContext>
      </LocalizationProvider>
    </MemoryRouter>
  </QueryClientProvider>,
)
