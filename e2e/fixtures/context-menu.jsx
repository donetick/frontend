import '../../src/i18n/config'
import '@meauxt/react-swipeable-list/dist/styles.css'

import {
  LeadingActions,
  SwipeableList,
  SwipeAction,
} from '@meauxt/react-swipeable-list'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'

import ActionMenu from '../../src/components/common/ActionMenu'
import { LocalizationProvider } from '../../src/contexts/LocalizationContext'
import ThemeContext from '../../src/contexts/ThemeContext'
import ChoreSwipeableItem from '../../src/views/Chores/components/ChoreSwipeableItem'
import MultiSelectToolbar from '../../src/views/Chores/components/MultiSelectToolbar'
import { useMultiSelect } from '../../src/views/Chores/hooks/useMultiSelect'
import { boardCardInteractions } from '../../src/views/Projects/projectLayout/boardCardInteractions'

const noop = () => {}

const Selection = () => {
  const [log, setLog] = useState([])
  const {
    bulkMenuAnchor,
    clearSelection,
    closeBulkMenu,
    isMultiSelectMode,
    openBulkMenu,
    selectedChores,
    toggleChoreSelection,
    toggleMultiSelectMode,
  } = useMultiSelect()
  const record = name => () => setLog(entries => [...entries, name])
  return (
    <section>
      <button onClick={toggleMultiSelectMode}>Select tasks</button>
      <output data-testid='selected'>
        {[...selectedChores].sort().join()}
      </output>
      <output data-testid='log'>{log.join()}</output>
      {[1, 2, 3].map(id => (
        <div
          key={id}
          style={{ padding: 12, width: 300 }}
          {...boardCardInteractions({
            isMultiSelectMode,
            onOpen: noop,
            onOpenContextMenu:
              isMultiSelectMode && (anchor => openBulkMenu(anchor, { id })),
            onSelectionToggle: () => toggleChoreSelection(id),
          })}
        >
          Bulk task {id}
        </div>
      ))}
      <MultiSelectToolbar
        isVisible={isMultiSelectMode}
        menuAnchor={bulkMenuAnchor}
        onArchive={noop}
        onClear={clearSelection}
        onComplete={record('complete')}
        onDelete={noop}
        onMenuClose={closeBulkMenu}
        onSelectAll={noop}
        onSetDueDate={parts => record(parts ? 'due' : 'no-due')()}
        onSetPriority={noop}
        onSkip={noop}
        selectedCount={selectedChores.size}
      />
    </section>
  )
}

const App = () => {
  const [anchorEl, setAnchorEl] = useState(null)
  const [opened, setOpened] = useState(0)
  const onOpen = () => setOpened(count => count + 1)
  return (
    <main>
      <output data-testid='opened'>{opened}</output>
      <SwipeableList>
        <ChoreSwipeableItem
          leadingActions={
            <LeadingActions>
              <SwipeAction onClick={() => {}}>Complete</SwipeAction>
            </LeadingActions>
          }
          onClick={onOpen}
          onOpenContextMenu={setAnchorEl}
        >
          <div data-testid='row' style={{ padding: 16 }}>
            Row task <button>Row button</button>
          </div>
        </ChoreSwipeableItem>
      </SwipeableList>
      <div
        data-testid='card'
        style={{ padding: 16, width: 300 }}
        {...boardCardInteractions({ onOpen, onOpenContextMenu: setAnchorEl })}
      >
        Board task
      </div>
      <ActionMenu
        anchorEl={anchorEl}
        items={[{ key: 'complete', label: 'Complete', onClick: () => {} }]}
        onClose={() => setAnchorEl(null)}
        title='Task'
      />
      <Selection />
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <LocalizationProvider>
    <ThemeContext>
      <App />
    </ThemeContext>
  </LocalizationProvider>,
)
