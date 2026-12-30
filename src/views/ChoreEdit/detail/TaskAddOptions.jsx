import {
  AttachFile,
  DocumentScanner,
  FolderOpen,
  HourglassEmpty,
  Label,
  LabelOutlined,
  LockOutlined,
  MoreHoriz,
  NotificationsNone,
  OutlinedFlag,
  Toll,
} from '@mui/icons-material'
import { Box, Button, CircularProgress } from '@mui/joy'
import { forwardRef } from 'react'
import { useTranslation } from 'react-i18next'

import ActionMenu from '../../../components/common/ActionMenu'
import { useDocumentScanner } from '../../../hooks/useDocumentScanner'
import { visibleLabels } from '../../../utils/Labels'
import Priorities from '../../../utils/Priorities'
import { hasReminders } from '../../../utils/Reminders'
import { getTaskKind, TASK_KIND } from '../../../utils/TaskDetail'
import { SHEET } from './TaskSheets'

// Enough for every common option and More to share one line.
const COLUMNS = 5

const AddButton = forwardRef(function AddButton(
  { children, icon, iconColor, loading = false, ...props },
  ref,
) {
  return (
    <Button
      ref={ref}
      variant='plain'
      color='neutral'
      aria-busy={loading || undefined}
      disabled={loading}
      {...props}
      sx={{
        color: 'text.secondary',
        flexDirection: 'column',
        fontSize: 13,
        fontWeight: 'normal',
        gap: 0.5,
        hyphens: 'auto',
        justifyContent: 'flex-start',
        lineHeight: 1.25,
        minHeight: 56,
        minWidth: 0,
        overflowWrap: 'anywhere',
        px: 0.25,
        py: 1,
        '& svg': { fontSize: 22, ...(iconColor && { color: iconColor }) },
      }}
    >
      {loading ? (
        <CircularProgress
          color='neutral'
          size='sm'
          sx={{ '--CircularProgress-size': '22px' }}
        />
      ) : (
        icon
      )}
      {children}
    </Button>
  )
})

/**
 * The settings a task could have and doesn't yet. Choosing one moves it up to
 * where it is shown. Priority and labels stay, showing what is set. The rarer
 * ones wait behind More. Saved tasks change project from the page's action menu, so only
 * a new one passes `canAddProject`.
 */
const TaskAddOptions = ({ canAddProject = false, files, onOpen, task }) => {
  const { t } = useTranslation('chores')
  const { isNativeScanner } = useDocumentScanner()
  const kind = getTaskKind(task)
  const priority = Priorities.find(item => item.value === task.priority)
  const labelCount = visibleLabels(task.labelsV2).length
  const canRemind =
    (kind === TASK_KIND.ONCE || kind === TASK_KIND.REPEATING) &&
    Boolean(task.nextDueDate)

  const common = [
    canRemind &&
      !(task.notification && hasReminders(task)) && {
        icon: <NotificationsNone />,
        key: SHEET.REMINDERS,
      },
    priority
      ? {
          'aria-label': `${t('priority')}: ${priority.name.trim()}`,
          icon: priority.icon,
          iconColor: priority.color
            ? `${priority.color}.plainColor`
            : 'text.primary',
          key: SHEET.PRIORITY,
          label: priority.name.trim(),
        }
      : { icon: <OutlinedFlag />, key: SHEET.PRIORITY },
    labelCount > 0
      ? {
          icon: <Label />,
          key: SHEET.LABELS,
          label: t('taskPage.add.labelCount', { count: labelCount }),
        }
      : { icon: <LabelOutlined />, key: SHEET.LABELS },
    {
      icon: <AttachFile />,
      key: 'file',
      loading: files.uploading,
      onClick: files.pick,
    },
  ].filter(Boolean)
  const rare = [
    isNativeScanner && {
      disabled: files.uploading,
      icon: <DocumentScanner />,
      key: 'scan',
      onClick: files.scan,
    },
    canAddProject &&
      !task.projectId && { icon: <FolderOpen />, key: SHEET.PROJECT },
    !(task.points > 0) &&
      !task.requireApproval &&
      !task.completionActions?.length && {
        icon: <Toll />,
        key: SHEET.COMPLETION,
      },
    task.nextDueDate &&
      !(task.completionWindow > 0) && {
        icon: <HourglassEmpty />,
        key: SHEET.AVAILABILITY,
      },
    !task.isPrivate && { icon: <LockOutlined />, key: SHEET.VISIBILITY },
  ].filter(Boolean)

  return (
    <Box
      role='group'
      aria-label={t('taskPage.add.title')}
      sx={{
        display: 'grid',
        gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 80px))`,
        mt: 1.5,
        mx: -1,
      }}
    >
      {common.map(({ key, label, onClick, ...props }) => (
        <AddButton
          key={key}
          {...props}
          onClick={onClick || (() => onOpen(key))}
        >
          {label || t(`taskPage.add.${key}`)}
        </AddButton>
      ))}
      {rare.length > 0 && (
        <ActionMenu
          title={t('taskPage.add.title')}
          items={rare.map(item => ({
            ...item,
            label: t(`taskPage.add.${item.key}`),
            onClick: item.onClick || (() => onOpen(item.key)),
          }))}
          trigger={
            <AddButton icon={<MoreHoriz />}>
              {t('advancedOptions.more')}
            </AddButton>
          }
        />
      )}
    </Box>
  )
}

export default TaskAddOptions
