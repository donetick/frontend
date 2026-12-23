import { CheckRounded } from '@mui/icons-material'
import { Box, Typography } from '@mui/joy'
import { useQueryClient } from '@tanstack/react-query'
import moment from 'moment'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocalization } from '../../contexts/LocalizationContext'
import { useMarkChoreComplete } from '../../queries/ChoreQueries'
import { useNotification } from '../../service/NotificationProvider'
import { UndoChoreAction } from '../../utils/Fetcher'
import { haptic } from '../../utils/Onboarding'
import { enter } from './OnboardingParts'
import TaskSchedule from './TaskSchedule'

const DAYS_SHOWN = 7

const WeekStrip = () => {
  const { fmt } = useLocalization()
  return (
    <Box
      aria-hidden
      sx={{ display: 'flex', justifyContent: 'space-between', mb: 2.5 }}
    >
      {Array.from({ length: DAYS_SHOWN }, (_, index) => {
        const day = moment().add(index, 'days')
        const isToday = index === 0
        return (
          <Box
            key={index}
            sx={{
              width: 44,
              py: 0.75,
              borderRadius: '12px',
              textAlign: 'center',
              bgcolor: isToday ? 'primary.softBg' : 'transparent',
              color: isToday ? 'primary.plainColor' : 'text.primary',
            }}
          >
            <Typography
              level='body-xs'
              textColor={isToday ? 'inherit' : 'text.secondary'}
            >
              {fmt.date(day, 'ddd')}
            </Typography>
            <Typography textColor='inherit' sx={{ fontWeight: 700 }}>
              {fmt.date(day, 'D')}
            </Typography>
          </Box>
        )
      })}
    </Box>
  )
}

const TaskRow = ({ isDone, isSaving, onToggle, task }) => {
  const { t } = useTranslation()

  return (
    <Box
      component='button'
      type='button'
      role='checkbox'
      aria-checked={isDone}
      disabled={isSaving}
      onClick={onToggle}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        width: '100%',
        px: 1.75,
        py: 1.25,
        borderRadius: '14px',
        border: '1px solid',
        borderColor: isDone ? 'primary.500' : 'divider',
        bgcolor: isDone ? 'primary.softBg' : 'background.surface',
        font: 'inherit',
        textAlign: 'start',
        cursor: 'pointer',
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.500',
          outlineOffset: '2px',
        },
      }}
    >
      <Box
        sx={{
          flex: '0 0 auto',
          width: 22,
          height: 22,
          borderRadius: '6px',
          display: 'grid',
          placeItems: 'center',
          border: '1.5px solid',
          borderColor: isDone ? 'primary.500' : 'neutral.outlinedBorder',
          bgcolor: isDone ? 'primary.500' : 'transparent',
          color: 'common.white',
          '--Icon-color': 'currentColor',
          '& svg': { fontSize: '0.9rem' },
        }}
      >
        {isDone && <CheckRounded />}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          level='body-sm'
          textColor='text.primary'
          sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
        >
          {task.name}
        </Typography>
        <Typography level='body-xs' sx={{ color: 'text.secondary' }}>
          {isDone ? t('workspaceReady.done') : <TaskSchedule task={task} />}
        </Typography>
      </Box>
    </Box>
  )
}

/**
 * What the next days look like with the tasks just added. Ticking one really
 * completes it, and unticking takes that back.
 */
const WeekPreview = ({ tasks }) => {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { showError } = useNotification()
  const complete = useMarkChoreComplete()
  // As they were when ticked. The list itself moves a completed task to its
  // next date, or drops it, and the row should stay where it was.
  const [done, setDone] = useState({})
  const [saving, setSaving] = useState([])

  const shown = [
    ...tasks.filter(task => !done[task.id]),
    ...Object.values(done),
  ].sort(
    (a, b) =>
      new Date(a.nextDueDate) - new Date(b.nextDueDate) ||
      a.name.localeCompare(b.name),
  )
  const weekEnd = moment().startOf('day').add(DAYS_SHOWN, 'days')
  const groups = [
    {
      key: 'week',
      tasks: shown.filter(
        task => task.nextDueDate && weekEnd.isAfter(task.nextDueDate),
      ),
    },
    {
      key: 'later',
      label: t('workspaceReady.later'),
      tasks: shown.filter(
        task => task.nextDueDate && !weekEnd.isAfter(task.nextDueDate),
      ),
    },
    {
      key: 'anytime',
      label: t('workspaceReady.anytime'),
      tasks: shown.filter(task => !task.nextDueDate),
    },
  ].filter(group => group.tasks.length > 0)

  const setTicked = (task, isTicked) =>
    setDone(({ [task.id]: _previous, ...rest }) =>
      isTicked ? { ...rest, [task.id]: task } : rest,
    )

  const toggle = async task => {
    const isTicked = !done[task.id]
    haptic(isTicked ? 'medium' : 'light')
    setSaving(current => [...current, task.id])
    setTicked(task, isTicked)
    try {
      const response = isTicked
        ? await complete.mutateAsync({
            body: null,
            choreId: task.id,
            completedDate: null,
            performer: null,
          })
        : await UndoChoreAction(task.id)
      // A completion queued offline has no `ok`.
      if (!response || response.ok === false) throw new Error('Not saved')
      if (!isTicked) queryClient.invalidateQueries({ queryKey: ['chores'] })
    } catch {
      setTicked(task, !isTicked)
      showError({ message: t('workspaceReady.updateFailed') })
    } finally {
      setSaving(current => current.filter(id => id !== task.id))
    }
  }

  return (
    <Box sx={{ ...enter(120) }}>
      {shown.some(task => task.nextDueDate) && <WeekStrip />}
      {groups.map(group => (
        <Box key={group.key}>
          {group.label && (
            <Typography
              level='title-sm'
              component='h2'
              sx={{ mb: 1, mt: 2, color: 'text.secondary', fontWeight: 600 }}
            >
              {group.label}
            </Typography>
          )}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {group.tasks.map(task => (
              <TaskRow
                key={task.id}
                isDone={Boolean(done[task.id])}
                isSaving={saving.includes(task.id) || task._pendingCreate}
                task={task}
                onToggle={() => toggle(task)}
              />
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  )
}

export default WeekPreview
