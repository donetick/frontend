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
import { cardSx, Stage, TaskCard } from './OnboardingVignettes'
import TaskSchedule from './TaskSchedule'

const DAYS_SHOWN = 7

/** The next seven days, with a dot under each one that has something due. */
export const WeekStrip = ({ tasks }) => {
  const { fmt } = useLocalization()
  return (
    <Stage sx={{ maxWidth: 'none', mb: 4, ...enter(0) }}>
      <Box
        sx={{
          ...cardSx,
          display: 'flex',
          justifyContent: 'space-between',
          px: 1,
          py: 1.25,
        }}
      >
        {Array.from({ length: DAYS_SHOWN }, (_, index) => {
          const day = moment().add(index, 'days')
          const isToday = index === 0
          const isBusy = tasks.some(
            task => task.nextDueDate && day.isSame(task.nextDueDate, 'day'),
          )
          return (
            <Box
              key={index}
              sx={{
                flex: 1,
                maxWidth: 44,
                py: 0.75,
                borderRadius: '14px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                bgcolor: isToday ? 'primary.softBg' : 'transparent',
              }}
            >
              <Typography level='body-xs' textColor='text.secondary'>
                {fmt.date(day, 'ddd')}
              </Typography>
              <Typography textColor='text.primary' sx={{ fontWeight: 700 }}>
                {fmt.date(day, 'D')}
              </Typography>
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  mt: 0.5,
                  borderRadius: '50%',
                  bgcolor: isBusy ? 'primary.500' : 'transparent',
                  animation: `dotIn 420ms cubic-bezier(0.22, 1, 0.36, 1) ${300 + index * 70}ms backwards`,
                  '@keyframes dotIn': {
                    from: { opacity: 0, transform: 'scale(0.6)' },
                  },
                }}
              />
            </Box>
          )
        })}
      </Box>
    </Stage>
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

  return groups.map(group => (
    <Box key={group.key}>
      {group.label && (
        <Typography
          level='title-sm'
          component='h2'
          sx={{ mb: 1, mt: 2.5, color: 'text.secondary', fontWeight: 600 }}
        >
          {group.label}
        </Typography>
      )}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {group.tasks.map((task, index) => (
          <TaskCard
            key={task.id}
            disabled={saving.includes(task.id) || task._pendingCreate}
            enterDelay={120 + index * 70}
            isTicked={Boolean(done[task.id])}
            meta={
              done[task.id] ? (
                t('workspaceReady.done')
              ) : (
                <TaskSchedule task={task} />
              )
            }
            repeats={!done[task.id] && task.frequencyType !== 'once'}
            title={task.name}
            onToggle={() => toggle(task)}
          />
        ))}
      </Box>
    </Box>
  ))
}

export default WeekPreview
