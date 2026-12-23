import '@meauxt/react-swipeable-list/dist/styles.css'

import { SwipeableList } from '@meauxt/react-swipeable-list'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'

import ChoreSwipeableItem from '../../src/views/Chores/components/ChoreSwipeableItem'
import { useMultiSelect } from '../../src/views/Chores/hooks/useMultiSelect'

const TASKS = [1, 2, 3, 4, 5].map(id => ({ id }))

const App = () => {
  const [opened, setOpened] = useState([])
  const [completed, setCompleted] = useState([])
  const {
    enterMultiSelectWithChore,
    isMultiSelectMode,
    selectChoreByClick,
    selectedChores,
    toggleChoreSelection,
  } = useMultiSelect()
  return (
    <main>
      <output data-testid='opened'>{opened.join()}</output>
      <output data-testid='completed'>{completed.join()}</output>
      <output data-testid='selected'>
        {[...selectedChores].sort().join()}
      </output>
      <SwipeableList>
        {TASKS.map(({ id }) => (
          <ChoreSwipeableItem
            key={id}
            longPressEnabled
            onClick={() =>
              isMultiSelectMode
                ? toggleChoreSelection(id)
                : setOpened(ids => [...ids, id])
            }
            onLongPress={() => enterMultiSelectWithChore(id)}
            onModifierClick={isRange => selectChoreByClick(id, isRange, TASKS)}
          >
            <div style={{ padding: 16 }}>
              {isMultiSelectMode && (
                <input
                  type='checkbox'
                  aria-label={`Pick ${id}`}
                  checked={selectedChores.has(id)}
                  onChange={() => toggleChoreSelection(id)}
                  onClick={event => event.stopPropagation()}
                />
              )}
              <span>Task {id}</span>
              <button
                onClick={event => {
                  event.stopPropagation()
                  setCompleted(ids => [...ids, id])
                }}
              >
                Complete {id}
              </button>
            </div>
          </ChoreSwipeableItem>
        ))}
      </SwipeableList>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
