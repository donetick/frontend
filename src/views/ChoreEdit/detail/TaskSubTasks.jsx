import { Add } from '@mui/icons-material'
import { Box, Button, Input, Typography } from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { countSubTasks } from '../../../utils/TaskDetail'
import { namedSubTasks, nextSubTaskId } from '../../../utils/TaskDraft'
import SubTasks from '../../components/SubTask'
import Section from './Section'

const CLICK_SETTLES_MS = 250

const appendSubTask = (subTasks, name) => [
  ...subTasks,
  {
    completedAt: null,
    id: nextSubTaskId(subTasks),
    name,
    orderId:
      Math.max(
        -1,
        ...subTasks
          .filter(item => item.parentId === null)
          .map(item => item.orderId),
      ) + 1,
    parentId: null,
  },
]

/**
 * The checklist. Adding a step is always one field away; renaming, nesting,
 * reordering and deleting happen together behind Edit.
 *
 * `onSave` takes a function of the latest task, so steps added in quick
 * succession build on each other. `flushRef` receives a function that adds a
 * step still being typed.
 */
const TaskSubTasks = ({
  autoFocus,
  canEdit,
  choreId,
  flushRef,
  isDraft = false,
  onSave,
  onToggled,
  performers,
  readOnly,
  subTasks,
}) => {
  const { t } = useTranslation('chores')
  const [draft, setDraft] = useState(null)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef(null)
  const typed = useRef('')
  const blurTimer = useRef(null)
  const [arranging, setArranging] = useState(false)
  // A task that isn't created yet has nothing to save: its steps change in
  // place, so none are lost when it is created mid-edit.
  const editing = isDraft ? arranging : draft !== null

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  const change = next =>
    onSave(latest => ({
      subTasks: typeof next === 'function' ? next(latest.subTasks) : next,
    }))

  const type = value => {
    typed.current = value
    setName(value)
  }

  const add = () => {
    clearTimeout(blurTimer.current)
    const step = typed.current.trim()
    if (!step) return
    type('')
    onSave(latest => ({ subTasks: appendSubTask(latest.subTasks || [], step) }))
  }
  if (flushRef) flushRef.current = add

  // Leaving the field keeps what was typed. The new row pushes the page down,
  // so it waits for the click that took the focus to land first.
  const addAfterClick = () => {
    blurTimer.current = setTimeout(add, CLICK_SETTLES_MS)
  }

  const start = () => {
    const step = typed.current.trim()
    add()
    if (isDraft) setArranging(true)
    else setDraft(step ? appendSubTask(subTasks, step) : subTasks)
  }

  const finish = async () => {
    if (isDraft) {
      setArranging(false)
      return
    }
    setSaving(true)
    const saved = await onSave({ subTasks: namedSubTasks(draft) })
    setSaving(false)
    if (saved) setDraft(null)
  }

  return (
    <Section
      title={t('choreView.subtasks')}
      aside={
        <Box sx={{ alignItems: 'center', display: 'flex', gap: 1.5 }}>
          {!isDraft && !editing && subTasks.length > 0 && (
            <Typography level='body-sm' sx={{ color: 'text.secondary' }}>
              {t('choreView.subtaskProgress', countSubTasks(subTasks))}
            </Typography>
          )}
          {canEdit && (editing || subTasks.length > 0) && (
            <Button
              size='sm'
              variant='plain'
              loading={saving}
              onClick={editing ? finish : start}
              sx={{ minHeight: 44, mx: -1, px: 1 }}
            >
              {t(editing ? 'common:done' : 'common:edit')}
            </Button>
          )}
        </Box>
      }
    >
      {(editing || subTasks.length > 0) && (
        <SubTasks
          key={editing ? 'edit' : 'view'}
          choreId={choreId}
          editMode={editing}
          performers={performers}
          readOnly={readOnly || isDraft}
          tasks={draft ?? subTasks}
          setTasks={editing ? (isDraft ? change : setDraft) : onToggled}
        />
      )}
      {canEdit && !editing && (
        <Input
          variant='plain'
          placeholder={t('subTask.addTitle')}
          startDecorator={<Add />}
          value={name}
          onChange={event => type(event.target.value)}
          onFocus={() => clearTimeout(blurTimer.current)}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            // Ctrl/Cmd+Enter creates the task.
            if (event.ctrlKey || event.metaKey) return
            event.preventDefault()
            event.stopPropagation()
            add()
          }}
          onBlur={addAfterClick}
          slotProps={{
            input: {
              'aria-label': t('subTask.addTitle'),
              enterKeyHint: 'done',
              ref: inputRef,
            },
          }}
          sx={{ bgcolor: 'transparent', minHeight: 44, mx: -1, px: 1 }}
        />
      )}
    </Section>
  )
}

export default TaskSubTasks
