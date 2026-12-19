import {
  AttachFile,
  Checklist,
  DocumentScanner,
  Flag,
  FolderOpen,
  HourglassEmpty,
  LabelOutlined,
  LockOutlined,
  MoreHoriz,
  NotificationsNone,
  Toll,
} from '@mui/icons-material'
import { Box, Button, Typography } from '@mui/joy'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDocumentScanner } from '../../../hooks/useDocumentScanner'
import { visibleLabels } from '../../../utils/Labels'
import { getTaskKind, TASK_KIND } from '../../../utils/TaskDetail'
import { SHEET } from './TaskSheets'

/**
 * Everything a task could have and doesn't yet. Setting one moves it up to
 * where it is shown, so this row only ever shrinks. The rarer ones wait
 * behind More.
 */
const TaskAddOptions = ({
  files,
  hasProjects,
  hasSubTasks,
  onAddSubTasks,
  onOpen,
  task,
}) => {
  const { t } = useTranslation('chores')
  const [showAll, setShowAll] = useState(false)
  const { isNativeScanner } = useDocumentScanner()
  const kind = getTaskKind(task)
  const canRemind =
    (kind === TASK_KIND.ONCE || kind === TASK_KIND.REPEATING) &&
    Boolean(task.nextDueDate)

  const options = [
    !hasSubTasks && {
      icon: <Checklist />,
      key: 'subtasks',
      onClick: onAddSubTasks,
    },
    canRemind &&
      !task.notificationMetadata?.templates?.length && {
        icon: <NotificationsNone />,
        key: SHEET.REMINDERS,
      },
    !task.priority && { icon: <Flag />, key: SHEET.PRIORITY },
    visibleLabels(task.labelsV2).length === 0 && {
      icon: <LabelOutlined />,
      key: SHEET.LABELS,
    },
    {
      icon: <AttachFile />,
      key: 'file',
      loading: files.uploading,
      onClick: files.pick,
    },
    isNativeScanner && {
      disabled: files.uploading,
      icon: <DocumentScanner />,
      key: 'scan',
      onClick: files.scan,
    },
    hasProjects &&
      !task.projectId && {
        icon: <FolderOpen />,
        key: SHEET.PROJECT,
        rare: true,
      },
    !(task.points > 0) &&
      !task.requireApproval &&
      !task.completionActions?.length && {
        icon: <Toll />,
        key: SHEET.COMPLETION,
        rare: true,
      },
    task.nextDueDate &&
      !(task.completionWindow > 0) && {
        icon: <HourglassEmpty />,
        key: SHEET.AVAILABILITY,
        rare: true,
      },
    !task.isPrivate && {
      icon: <LockOutlined />,
      key: SHEET.VISIBILITY,
      rare: true,
    },
  ].filter(Boolean)
  const rare = options.filter(option => option.rare)
  const visible = showAll ? options : options.filter(option => !option.rare)

  const chip = {
    color: 'neutral',
    size: 'sm',
    sx: { borderRadius: 'xl', fontWeight: 'md', minHeight: 44, px: 1.5 },
    variant: 'outlined',
  }

  return (
    <Box component='section' sx={{ mb: 3, mt: 3 }}>
      <Typography component='h2' level='title-sm' sx={{ mb: 1 }}>
        {t('taskPage.add.title')}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {visible.map(({ icon, key, onClick, rare: _rare, ...props }) => (
          <Button
            key={key}
            {...chip}
            {...props}
            startDecorator={icon}
            onClick={onClick || (() => onOpen(key))}
          >
            {t(`taskPage.add.${key}`)}
          </Button>
        ))}
        {!showAll && rare.length > 0 && (
          <Button
            {...chip}
            variant='plain'
            startDecorator={<MoreHoriz />}
            onClick={() => setShowAll(true)}
          >
            {t('advancedOptions.more')}
          </Button>
        )}
      </Box>
    </Box>
  )
}

export default TaskAddOptions
