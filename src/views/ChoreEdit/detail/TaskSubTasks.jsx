import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Add } from '@mui/icons-material'
import { Box, Input, Typography } from '@mui/joy'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNotification } from '../../../service/NotificationProvider'
import { CompleteSubTask } from '../../../utils/Fetcher'
import {
  addSubTask,
  flattenSubTasks,
  moveSubTask,
  nestSubTask,
  removeSubTask,
  renameSubTask,
  shiftSubTask,
  toggleSubTask,
  unnestSubTask,
} from '../../../utils/SubTaskTree'
import { countSubTasks } from '../../../utils/TaskDetail'
import SubTaskRow, { INDENT, LEADING_SX, MAX_INDENT_LEVEL } from './SubTaskRow'

const CLICK_SETTLES_MS = 250

// Long enough that a swipe still scrolls and a drag still selects text.
const HOLD = { activationConstraint: { delay: 250, tolerance: 6 } }

const ACTIONS = {
  down: (subTasks, id) => shiftSubTask(subTasks, id, 1),
  nest: nestSubTask,
  unnest: unnestSubTask,
  up: (subTasks, id) => shiftSubTask(subTasks, id, -1),
}

/**
 * A key per row that outlives the id change when the server stores a new
 * step, so one being edited at that moment keeps its focus and its text.
 */
const useRowKeys = rows => {
  const state = useRef({ count: 0, keys: new Map(), rows: [] })
  const { keys, rows: previous } = state.current
  const ids = new Set(rows.map(({ item }) => item.id))
  const next = new Map()
  rows.forEach(({ item }, index) => {
    const was = previous[index]?.item
    const wasStored =
      was?.id < 0 && item.id > 0 && !ids.has(was.id) && was.name === item.name
    next.set(
      item.id,
      keys.get(item.id) ??
        (wasStored ? keys.get(was.id) : `step-${state.current.count++}`),
    )
  })
  state.current.keys = next
  state.current.rows = rows
  return {
    keys: next,
    reserveKey: id => {
      const key = `step-${state.current.count++}`
      state.current.keys.set(id, key)
      return key
    },
    getId: key => {
      for (const [id, rowKey] of state.current.keys) {
        if (rowKey === key) return id
      }
      return null
    },
  }
}

/**
 * The steps of a task, worked on right where they are read. Adding one is
 * always a tap away; without steps that line is all there is.
 *
 * `onSave` takes a function of the latest task, so changes in quick succession
 * build on each other. `onTicked` takes a function of the latest steps.
 * `flushRef` receives a function that keeps whatever is still being typed.
 * `inputRef` receives the field for adding a step.
 */
const TaskSubTasks = ({
  autoFocus = false,
  canEdit,
  canTick = false,
  choreId,
  currentUserId,
  flushRef,
  inputRef: inputRefProp,
  onSave,
  onTicked,
  performers,
  subTasks,
}) => {
  const { t } = useTranslation('chores')
  const { showError } = useNotification()
  const [name, setName] = useState('')
  const [parentKey, setParentKey] = useState(null)
  const ownInputRef = useRef(null)
  const inputRef = inputRefProp || ownInputRef
  const listRef = useRef(null)
  const typed = useRef('')
  const blurTimer = useRef(null)
  const sensors = useSensors(
    useSensor(MouseSensor, HOLD),
    useSensor(TouchSensor, HOLD),
  )
  const rows = flattenSubTasks(subTasks)
  const { getId, keys, reserveKey } = useRowKeys(rows)
  const parentIndex = rows.findIndex(
    ({ item }) => keys.get(item.id) === parentKey,
  )
  const parent = rows[parentIndex]
  let addIndex = rows.length
  if (parent) {
    addIndex = parentIndex + 1
    while (rows[addIndex]?.depth > parent.depth) addIndex++
  }

  const change = (update, options) =>
    onSave(latest => ({ subTasks: update(latest.subTasks || []) }), options)

  const type = value => {
    typed.current = value
    setName(value)
  }

  const add = ({ close = false, nest = false } = {}) => {
    clearTimeout(blurTimer.current)
    const step = typed.current.trim()
    const parentId = getId(parentKey)
    type('')
    if (close) setParentKey(null)
    if (!step || (parentKey !== null && parentId === null)) return
    let addedId
    change(steps => {
      if (parentId !== null && !steps.some(item => item.id === parentId))
        return steps
      const next = addSubTask(steps, step, parentId)
      addedId = next.at(-1).id
      return next
    })
    // Track the new parent by its row key, not its temporary server id.
    if (nest && addedId !== undefined) setParentKey(reserveKey(addedId))
  }

  if (flushRef) {
    flushRef.current = () => {
      // Leaving a step's text saves it.
      if (listRef.current?.contains(document.activeElement)) {
        document.activeElement.blur()
      }
      add({ close: true })
    }
  }

  // Leaving the field keeps what was typed. Wait for the click to land before
  // changing the layout, including when dismissing an empty nested draft.
  const addAfterClick = () => {
    clearTimeout(blurTimer.current)
    blurTimer.current = setTimeout(() => add({ close: true }), CLICK_SETTLES_MS)
  }

  const focusStep = index => {
    const target = listRef.current?.querySelectorAll('[contenteditable]')[index]
    if (!target) return false
    target.focus()
    const selection = window.getSelection()
    selection.selectAllChildren(target)
    selection.collapseToEnd()
    return true
  }

  const focusAdd = () => inputRef.current?.focus()

  const remove = (id, index, { refocus }) => {
    if (refocus && !focusStep(index - 1)) focusAdd()
    change(steps => removeSubTask(steps, id), { undo: true })
  }

  const toggle = async step => {
    const at = new Date().toISOString()
    const tick = steps =>
      toggleSubTask(steps, step.id, { at, by: currentUserId })
    if (step.id < 0) {
      // Not stored yet, so it can only be saved along with the task.
      change(tick)
      return
    }
    const before = new Map(subTasks.map(item => [item.id, item]))
    const changed = tick(subTasks).filter(item => item !== before.get(item.id))
    onTicked(tick)
    try {
      await Promise.all(
        changed
          .filter(item => item.id > 0)
          .map(item =>
            CompleteSubTask(item.id, Number(choreId), item.completedAt),
          ),
      )
    } catch (error) {
      const ids = new Set(changed.map(item => item.id))
      onTicked(steps =>
        steps.map(item => {
          if (!ids.has(item.id)) return item
          const { completedAt, completedBy } = before.get(item.id)
          return { ...item, completedAt, completedBy }
        }),
      )
      showError({ message: error.message || t('permissions.failed') })
    }
  }

  const addInput = (
    <Input
      autoFocus={Boolean(parent) || autoFocus}
      variant='plain'
      placeholder={t('subTask.addTitle')}
      startDecorator={
        <Box sx={LEADING_SX}>
          <Add sx={{ fontSize: 22 }} />
        </Box>
      }
      value={name}
      onChange={event => type(event.target.value)}
      onFocus={() => clearTimeout(blurTimer.current)}
      onKeyDown={event => {
        // Ctrl/Cmd+Enter creates the task.
        if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey)
          return
        if (event.key === 'Enter') {
          event.preventDefault()
          event.stopPropagation()
          if (event.shiftKey && !typed.current.trim()) {
            if (parent) focusStep(parentIndex)
            else inputRef.current?.blur()
            add({ close: true })
          } else {
            add({ nest: event.shiftKey })
          }
        } else if (event.key === 'Escape' && !event.altKey && !event.shiftKey) {
          event.preventDefault()
          event.stopPropagation()
          type('')
          if (parent) focusStep(parentIndex)
          else inputRef.current?.blur()
          add({ close: true })
        } else if (!event.altKey && !event.shiftKey) {
          const next = event.key === 'ArrowUp' ? addIndex - 1 : addIndex
          if (
            (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
            focusStep(next)
          ) {
            event.preventDefault()
            event.stopPropagation()
            add({ close: true })
          }
        }
      }}
      onBlur={addAfterClick}
      slotProps={{
        input: {
          'aria-label': t('subTask.addTitle'),
          enterKeyHint: 'done',
          ref: inputRef,
        },
      }}
      sx={{
        '--Input-decoratorChildHeight': '28px',
        '--Input-gap': '12px',
        bgcolor: 'transparent',
        minHeight: 44,
        mx: -1,
        px: 1,
      }}
    />
  )

  const editors = rows.map(({ canNest, depth, item }, index) => (
    <SubTaskRow
      key={keys.get(item.id)}
      canEdit={canEdit}
      canNest={canNest}
      canTick={canTick}
      depth={depth}
      doneBy={performers?.find(p => p.userId === item.completedBy)?.displayName}
      step={item}
      onChange={(action, text) =>
        change(steps =>
          ACTIONS[action](renameSubTask(steps, item.id, text), item.id),
        )
      }
      onAddChild={() => {
        add()
        setParentKey(keys.get(item.id))
      }}
      onDelete={options => remove(item.id, index, options)}
      onNavigate={direction => {
        const next = index + direction
        if (!parent && next === rows.length) focusAdd()
        else focusStep(next)
      }}
      onRename={text => change(steps => renameSubTask(steps, item.id, text))}
      onToggle={() => toggle(item)}
    />
  ))
  if (canEdit && parent) {
    editors.splice(
      addIndex,
      0,
      <Box
        component='li'
        key={`add-${parentKey}`}
        sx={{
          listStyle: 'none',
          paddingInlineStart: `${Math.min(parent.depth + 1, MAX_INDENT_LEVEL) * INDENT}px`,
        }}
      >
        {addInput}
      </Box>,
    )
  }

  if (rows.length === 0 && !canEdit) return null

  return (
    <Box component='section' sx={{ mt: rows.length > 0 ? 2 : 1 }}>
      {rows.length > 0 && (
        <Box
          sx={{
            alignItems: 'baseline',
            display: 'flex',
            justifyContent: 'space-between',
            mb: 0.5,
          }}
        >
          <Typography component='h2' level='title-md'>
            {t('choreView.subtasks')}
          </Typography>
          {onTicked && (
            <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('choreView.subtaskProgress', countSubTasks(subTasks))}
            </Typography>
          )}
        </Box>
      )}

      {rows.length > 0 && (
        <DndContext
          collisionDetection={closestCenter}
          sensors={sensors}
          onDragEnd={({ active, over }) => {
            if (over) change(steps => moveSubTask(steps, active.id, over.id))
          }}
        >
          <SortableContext
            items={rows.map(({ item }) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            <Box component='ul' ref={listRef} sx={{ m: 0, p: 0 }}>
              {editors}
            </Box>
          </SortableContext>
        </DndContext>
      )}

      {canEdit && !parent && addInput}
    </Box>
  )
}

export default TaskSubTasks
