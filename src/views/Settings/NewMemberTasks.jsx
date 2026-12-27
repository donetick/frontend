import { Box, Checkbox, CircularProgress, Typography } from '@mui/joy'
import PropTypes from 'prop-types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import AppModal from '../../components/common/AppModal'
import ModalActions from '../../components/common/ModalActions'
import { usePaywall } from '../../contexts/PaywallContext'
import { useChores, useUpdateChore } from '../../queries/ChoreQueries'
import { useUserProfile } from '../../queries/UserQueries'
import { useNotification } from '../../service/NotificationProvider'
import { canGiveTaskToNewMember } from '../../utils/ChoreAccess'
import { GetChoreByID } from '../../utils/Fetcher'
import { readNewTaskDefaults } from '../../utils/NewTaskDefaults'
import { newTask, toTaskRequest } from '../../utils/TaskDraft'
import { useProjects } from '../Projects/ProjectQueries'

const NewMemberTasks = ({ member, onClose }) => {
  const { t } = useTranslation(['settings', 'chores'])
  const navigate = useNavigate()
  const { data: profile } = useUserProfile()
  const { data, isError, isPending } = useChores()
  const { data: projects = [] } = useProjects()
  const { isPlus } = usePaywall()
  const { mutateAsync } = useUpdateChore()
  const { showNotification } = useNotification()
  const [selected, setSelected] = useState([])
  const [saving, setSaving] = useState(false)
  const [failedCount, setFailedCount] = useState(0)
  const name = member.displayName || member.username
  const userId = member.userId

  const canAssign = task => canGiveTaskToNewMember(task, profile, projects)
  const tasks = (data?.res || []).filter(canAssign)
  const chosen = tasks.filter(task => selected.includes(task.id))

  const createTask = () => {
    const task = newTask({
      userId,
      defaults: { isPrivate: readNewTaskDefaults().isPrivate },
    })
    onClose()
    navigate('/chores/create', { state: { draft: { task } } })
  }

  const assign = async () => {
    setFailedCount(0)
    setSaving(true)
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
    setSaving(false)
    if (failed.length) {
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

  return (
    <AppModal
      open
      showHandle
      size='sm'
      title={t('circleSettings.memberJoined', { name })}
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
            secondary={{
              label: t('circleSettings.notNow'),
              onClick: onClose,
              disabled: saving,
            }}
            primary={
              chosen.length || saving
                ? {
                    label: t('circleSettings.assignTasks', {
                      count: chosen.length,
                    }),
                    loading: saving,
                    onClick: assign,
                  }
                : { label: t('circleSettings.createTask'), onClick: createTask }
            }
          />
        </>
      }
    >
      {isPending ? (
        <CircularProgress size='sm' />
      ) : (
        <Typography level='body-sm' sx={{ mb: 1 }}>
          {isError
            ? t('chores:board.retryCompleted')
            : tasks.length
              ? t('circleSettings.chooseTasks', { name })
              : t('circleSettings.firstTask', { name })}
        </Typography>
      )}
      {tasks.map(task => (
        <Box
          key={task.id}
          sx={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            minHeight: 44,
          }}
        >
          <Checkbox
            overlay
            disabled={saving}
            label={task.name}
            checked={selected.includes(task.id)}
            onChange={event =>
              setSelected(
                event.target.checked
                  ? [...selected, task.id]
                  : selected.filter(id => id !== task.id),
              )
            }
          />
        </Box>
      ))}
    </AppModal>
  )
}

NewMemberTasks.propTypes = {
  member: PropTypes.shape({
    userId: PropTypes.number.isRequired,
    displayName: PropTypes.string,
    username: PropTypes.string,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
}

export default NewMemberTasks
