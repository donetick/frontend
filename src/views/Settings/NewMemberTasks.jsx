import { Add, Repeat, Search } from '@mui/icons-material'
import {
  Avatar,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Input,
  List,
  ListItem,
  ListItemContent,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import AppModal from '../../components/common/AppModal'
import ModalActions from '../../components/common/ModalActions'
import { useLocalization } from '../../contexts/LocalizationContext'
import { usePaywall } from '../../contexts/PaywallContext'
import { useChores, useUpdateChore } from '../../queries/ChoreQueries'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { canGiveTaskToNewMember } from '../../utils/ChoreAccess'
import {
  formatDueDate,
  getRecurrentChipText,
} from '../../utils/ChoreCardHelpers'
import { GetChoreByID } from '../../utils/Fetcher'
import { resolvePhotoURL } from '../../utils/Helpers'
import { readNewTaskDefaults } from '../../utils/NewTaskDefaults'
import { isCustomFrequency } from '../../utils/RepeatPattern'
import { getTaskKind, TASK_KIND } from '../../utils/TaskDetail'
import { newTask, toTaskRequest } from '../../utils/TaskDraft'
import { useProjects } from '../Projects/ProjectQueries'

const SEARCH_FROM = 9

// Compact task rows don't always include the details of a custom repeat.
const taskSchedule = (task, timeFormat, t) => {
  const due = formatDueDate(task.nextDueDate, timeFormat)
  if (getTaskKind(task) === TASK_KIND.ONCE) {
    return due || t('chores:taskEditor.oneTimeTask')
  }
  const repeat =
    isCustomFrequency(task.frequencyType) && !task.frequencyMetadata
      ? t('chores:taskEditor.repeatingTask')
      : getRecurrentChipText(task)
  return [repeat, due].filter(Boolean).join(' · ')
}

const NewMemberTasks = ({ member, onClose }) => {
  const { t } = useTranslation(['settings', 'chores'])
  const navigate = useNavigate()
  const { timeFormat } = useLocalization()
  const { data: profile } = useUserProfile()
  const { data, isError, isPending } = useChores()
  const { data: projects = [] } = useProjects()
  const { isPlus } = usePaywall()
  const { mutateAsync } = useUpdateChore()
  const { showNotification } = useNotification()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState([])
  // Keep rows in place while each successful update leaves the eligible list.
  const [savingTasks, setSavingTasks] = useState(null)
  const saving = Boolean(savingTasks)
  const [failedCount, setFailedCount] = useState(0)
  const name = member.displayName || member.username
  const userId = member.userId

  const canAssign = task => canGiveTaskToNewMember(task, profile, projects)
  const tasks = savingTasks ?? (data?.res || []).filter(canAssign)
  const chosen = tasks.filter(task => selected.includes(task.id))

  const search = query.trim().toLocaleLowerCase()
  const visible = search
    ? tasks.filter(task => task.name.toLocaleLowerCase().includes(search))
    : tasks
  const hasTasks = tasks.length > 0
  const createAction = {
    label: t('circleSettings.createTask'),
    startDecorator: <Add />,
    onClick: createTask,
  }

  function createTask() {
    const task = newTask({
      userId,
      defaults: { isPrivate: readNewTaskDefaults().isPrivate },
    })
    onClose()
    navigate('/chores/create', { state: { draft: { task } } })
  }

  const assign = async () => {
    setFailedCount(0)
    setSavingTasks(tasks)
    const failed = []
    let queued = false
    for (const { id } of chosen) {
      try {
        // List rows omit details like steps. Recheck ownership before saving.
        const response = await GetChoreByID(id)
        const task = response.ok && (await response.json()).res
        if (!task || !canAssign(task)) {
          failed.push(id)
          continue
        }
        const saved = await mutateAsync(
          toTaskRequest(
            {
              ...task,
              assignedTo: userId,
              assignees: [{ userId }],
              assignStrategy: 'keep_last_assigned',
            },
            { isPlus },
          ),
        )
        if (saved._pendingUpdate) queued = true
      } catch {
        failed.push(id)
      }
    }
    setSavingTasks(null)
    if (failed.length) {
      setQuery('')
      setSelected(failed)
      setFailedCount(failed.length)
      return
    }
    showNotification({
      type: 'success',
      message: queued
        ? t('chores:actions.offlineQueued')
        : t('chores:actions.bulk.reassignedMessage', { count: chosen.length }),
    })
    onClose()
  }

  const assignAction = {
    label: chosen.length
      ? t('circleSettings.assignTasks', { count: chosen.length })
      : t('circleSettings.assign'),
    disabled: !chosen.length,
    loading: saving,
    onClick: assign,
    sx: { flex: { xs: 1, sm: 'none' } },
  }

  const renderTask = task => {
    const checked = selected.includes(task.id)
    const project = projects.find(item => item.id === task.projectId)
    const meta = [taskSchedule(task, timeFormat, t), project?.name]
      .filter(Boolean)
      .join(' · ')
    const toggle = () => {
      setFailedCount(0)
      setSelected(
        checked
          ? selected.filter(id => id !== task.id)
          : [...selected, task.id],
      )
    }
    return (
      <ListItem
        key={task.id}
        sx={{
          py: 1.25,
          px: 1.5,
          gap: 1.5,
          minHeight: 58,
          borderRadius: 0,
          bgcolor: checked
            ? 'rgba(var(--joy-palette-primary-mainChannel) / 0.08)'
            : 'background.surface',
          '&:not(:last-child)': {
            borderBottom: '1px solid',
            borderColor: 'divider',
          },
          '@media (hover: hover)': {
            '&:hover': {
              bgcolor: checked ? 'primary.softBg' : 'background.level1',
            },
          },
        }}
      >
        <Checkbox
          overlay
          disabled={saving}
          checked={checked}
          slotProps={{
            input: {
              'aria-label': task.name,
              'aria-describedby': `task-meta-${task.id}`,
            },
          }}
          onChange={toggle}
        />
        <ListItemContent sx={{ overflowWrap: 'anywhere' }}>
          <Typography level='title-sm' sx={{ fontWeight: 600 }}>
            {task.name}
          </Typography>
          <Typography
            id={`task-meta-${task.id}`}
            level='body-xs'
            textColor='text.secondary'
            startDecorator={
              getTaskKind(task) === TASK_KIND.REPEATING && (
                <Repeat sx={{ fontSize: 14 }} />
              )
            }
            sx={{ mt: 0.25 }}
          >
            {meta}
          </Typography>
        </ListItemContent>
      </ListItem>
    )
  }

  return (
    <AppModal
      open
      showHandle
      size='md'
      title={
        <Box
          component='span'
          sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}
        >
          <Avatar
            component='span'
            aria-hidden='true'
            alt=''
            src={resolvePhotoURL(member.image)}
            color='primary'
          >
            {name?.charAt(0).toUpperCase()}
          </Avatar>
          <Box component='span' sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            {t('circleSettings.memberJoined', { name })}
            {!isPending && !isError && (
              <Typography
                component='span'
                level='body-sm'
                sx={{
                  display: 'block',
                  color: 'text.secondary',
                  fontWeight: 400,
                  mt: 0.25,
                }}
              >
                {hasTasks
                  ? t('circleSettings.chooseTasks')
                  : t('circleSettings.firstTask', { name })}
              </Typography>
            )}
          </Box>
        </Box>
      }
      contentSx={{ pb: hasTasks ? 1 : 0 }}
      onClose={saving ? undefined : onClose}
      showCloseButton={!saving}
      footer={
        <>
          {failedCount > 0 && (
            <Typography
              role='alert'
              level='body-sm'
              color='danger'
              sx={{ mb: 1 }}
            >
              {t('circleSettings.assignFailed', { count: failedCount })}
            </Typography>
          )}
          <ModalActions
            sx={{ '& > button': { minHeight: 44 } }}
            secondary={{
              label: t('circleSettings.notNow'),
              variant: 'plain',
              onClick: onClose,
              disabled: saving,
            }}
            primary={hasTasks ? assignAction : !isPending && createAction}
          />
        </>
      }
    >
      {isPending && (
        <CircularProgress
          size='sm'
          sx={{ display: 'block', mx: 'auto', mb: 2 }}
        />
      )}
      {isError && (
        <Typography role='alert' level='body-sm' sx={{ mb: 2 }}>
          {t('chores:board.retryCompleted')}
        </Typography>
      )}
      {(tasks.length >= SEARCH_FROM || query) && (
        <Input
          type='search'
          placeholder={t('circleSettings.searchTasks')}
          slotProps={{
            input: { 'aria-label': t('circleSettings.searchTasks') },
          }}
          startDecorator={<Search />}
          disabled={saving}
          value={query}
          onChange={event => setQuery(event.target.value)}
          sx={{ mb: 1.5, minHeight: 44 }}
        />
      )}
      {visible.length > 0 && (
        <List
          variant='outlined'
          sx={{ borderRadius: 'lg', overflow: 'hidden', p: 0 }}
        >
          {visible.map(renderTask)}
        </List>
      )}
      {hasTasks && !visible.length && search && (
        <Typography
          role='status'
          level='body-sm'
          sx={{ textAlign: 'center', py: 2 }}
        >
          {t('chores:empty.noMatchTitle')}
        </Typography>
      )}
      {hasTasks && (
        <Button
          variant='plain'
          color='neutral'
          startDecorator={createAction.startDecorator}
          onClick={createTask}
          disabled={saving}
          sx={{ mt: 0.75, minHeight: 44 }}
        >
          {createAction.label}
        </Button>
      )}
    </AppModal>
  )
}

NewMemberTasks.propTypes = {
  member: PropTypes.shape({
    userId: PropTypes.number.isRequired,
    displayName: PropTypes.string,
    image: PropTypes.string,
    username: PropTypes.string,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
}

export default NewMemberTasks
