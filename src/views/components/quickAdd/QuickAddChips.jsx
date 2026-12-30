import {
  AllInclusive,
  AttachFile,
  CalendarMonth,
  Checklist,
  DocumentScanner,
  Group,
  HourglassEmpty,
  Label,
  LockOutlined,
  MoreHoriz,
  NotificationsNone,
  OpenInFull,
  OutlinedFlag,
  Person,
  PhotoLibrary,
  Repeat,
  TaskAlt,
  Toll,
  Webhook,
} from '@mui/icons-material'
import { Box, Button, CircularProgress, IconButton, Typography } from '@mui/joy'
import { useTranslation } from 'react-i18next'

import ActionMenu from '../../../components/common/ActionMenu'
import KeyboardShortcutHint from '../../../components/common/KeyboardShortcutHint'
import { useLocalization } from '../../../contexts/LocalizationContext'
import { formatDueDate } from '../../../utils/ChoreCardHelpers'
import { visibleLabels } from '../../../utils/Labels'
import Priorities from '../../../utils/Priorities'
import { useQuickAddMoreFields } from '../../../utils/QuickAddFieldsPreference'
import { hasAdaptiveReminder } from '../../../utils/Reminders'
import { describeTaskReminders } from '../../../utils/ReminderText'
import { getTaskKind, TASK_KIND } from '../../../utils/TaskDetail'
import { describeBounds } from '../../ChoreEdit/detail/describeBounds'
import { describeRepeat } from '../../ChoreEdit/detail/describeRepeat'
import ReminderDelivery from '../../ChoreEdit/detail/ReminderDelivery'
import { SHEET } from '../../ChoreEdit/detail/TaskSheets'

const FieldChip = ({
  field: { color, icon, label, loading, name, value },
  onClick,
}) => (
  <Button
    size='sm'
    variant={value ? 'soft' : 'plain'}
    color={value ? color || 'primary' : 'neutral'}
    aria-label={value ? `${name}: ${value}` : undefined}
    disabled={loading}
    onClick={onClick}
    startDecorator={loading ? <CircularProgress size='sm' /> : icon}
    sx={{
      '--Button-gap': '6px',
      borderRadius: 20,
      fontSize: 14,
      fontWeight: 'md',
      maxWidth: '100%',
      minHeight: 40,
      px: 1.25,
      '& svg': { fontSize: 18 },
    }}
  >
    <Box
      component='span'
      sx={{
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {value || label || name}
    </Box>
  </Button>
)

const REPEAT_ICONS = {
  [TASK_KIND.ALWAYS]: <AllInclusive />,
  [TASK_KIND.TRIGGER]: <Webhook />,
}

/**
 * One line of what a new task has: when, who and how often, plus anything else
 * once it is set. The rest waits behind More. Every chip opens the same sheet
 * as the task page.
 *
 * A field with `fieldId` can be moved in or out of More from settings.
 */
const QuickAddChips = ({
  currentUserId,
  files,
  hasSubTasks,
  members,
  onAddSubTasks,
  onOpen,
  onOpenFullPage,
  onScan,
  onSelectPhoto,
  showShortcuts,
  task,
}) => {
  const { t } = useTranslation(['chores', 'history'])
  const { language, timeFormat } = useLocalization()
  const moreFields = useQuickAddMoreFields()

  const kind = getTaskKind(task)
  const scheduled = kind === TASK_KIND.ONCE || kind === TASK_KIND.REPEATING
  const labels = visibleLabels(task.labelsV2)
  const priority = Priorities.find(item => item.value === task.priority)
  const templates = task.notificationMetadata?.templates || []
  const reminderText = describeTaskReminders(task, t)

  const describeWho = () => {
    if (!task.assignedTo) return t('choreCard.anyone')
    const name =
      task.assignedTo === currentUserId
        ? t('addTask.you')
        : members.find(({ userId }) => userId === task.assignedTo)?.displayName
    const others = task.assignees.length - 1
    return others > 0 ? `${name} +${others}` : name
  }

  const fields = [
    scheduled && {
      fieldId: 'dueDate',
      icon: <CalendarMonth />,
      key: SHEET.WHEN,
      label: t('addTask.date'),
      name: t('dueDate'),
      value: formatDueDate(task.nextDueDate, timeFormat),
    },
    {
      fieldId: 'assignee',
      icon: task.assignedTo ? <Person /> : <Group />,
      key: SHEET.WHO,
      name: t('assignee.label'),
      value: describeWho(),
    },
    {
      fieldId: 'repeat',
      icon: REPEAT_ICONS[kind] || <Repeat />,
      key: SHEET.REPEAT,
      name: t('taskPage.repeat.title'),
      value: {
        [TASK_KIND.ALWAYS]: () => t('taskEditor.alwaysAvailable'),
        [TASK_KIND.ONCE]: () => null,
        [TASK_KIND.REPEATING]: () =>
          [describeRepeat(task, t), describeBounds(task, t, language)]
            .filter(Boolean)
            .join(' · '),
        [TASK_KIND.TRIGGER]: () => t('taskEditor.triggeredByAThing'),
      }[kind](),
    },
    {
      color: priority?.color,
      fieldId: 'priority',
      icon: priority?.icon || <OutlinedFlag />,
      key: SHEET.PRIORITY,
      name: t('priority'),
      value: priority?.name.trim(),
    },
    {
      fieldId: 'labels',
      icon: <Label />,
      key: SHEET.LABELS,
      name: t('choreEdit.labels'),
      value:
        labels.length > 1
          ? t('taskPage.add.labelCount', { count: labels.length })
          : labels[0]?.name,
    },
    scheduled &&
      task.nextDueDate && {
        fieldId: 'notifications',
        icon: <NotificationsNone />,
        key: SHEET.REMINDERS,
        name: t('taskPage.add.reminders'),
        value: reminderText,
      },
    {
      // The files themselves are listed below, so this only ever adds one.
      fieldId: 'attachments',
      icon: <AttachFile />,
      key: 'file',
      loading: files.uploading,
      name: t('taskPage.add.file'),
      onClick: files.pick,
    },
    {
      fieldId: 'points',
      icon: task.points > 0 ? <Toll /> : <TaskAlt />,
      key: SHEET.COMPLETION,
      name: t('taskPage.add.completion'),
      value: [
        task.points > 0 && t('history:detail.points', { count: task.points }),
        task.requireApproval && t('taskEditor.approvalRequired'),
        task.completionActions?.length > 0 &&
          t('taskEditor.thingActions', {
            count: task.completionActions.length,
          }),
      ]
        .filter(Boolean)
        .join(' · '),
    },
    task.nextDueDate && {
      icon: <HourglassEmpty />,
      key: SHEET.AVAILABILITY,
      name: t('taskPage.add.availability'),
      value:
        task.completionWindow > 0
          ? t('taskPage.availability.summary', { count: task.completionWindow })
          : null,
    },
    // A private project decides this for its tasks.
    !task.project?.isPrivate && {
      icon: <LockOutlined />,
      key: SHEET.VISIBILITY,
      name: t('taskPage.add.visibility'),
      value: task.isPrivate ? t('taskPage.visibility.limited') : null,
    },
  ].filter(Boolean)

  // Yourself is who a task is for unless you say otherwise.
  const isDefaultWho =
    task.assignees.length === 1 && task.assignedTo === currentUserId
  const waits = ({ fieldId, key, loading, value }) =>
    !loading &&
    (!value || (key === SHEET.WHO && isDefaultWho)) &&
    (!fieldId || moreFields.includes(fieldId))
  const open = ({ key, onClick }) => onClick || (() => onOpen(key))

  return (
    <Box
      role='group'
      aria-label={t('taskPage.add.title')}
      sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mx: -0.5 }}
    >
      {fields
        .filter(field => !waits(field))
        .map(field => (
          <FieldChip key={field.key} field={field} onClick={open(field)} />
        ))}
      <ActionMenu
        title={t('taskPage.add.title')}
        items={[
          !hasSubTasks && {
            endDecorator: (
              <KeyboardShortcutHint
                reserveSpace
                shortcut='J'
                show={showShortcuts}
              />
            ),
            icon: <TaskAlt />,
            key: 'subtasks',
            label: t('addTask.subtasksChip'),
            onClick: onAddSubTasks,
          },
          ...fields.filter(waits).map(field => ({
            icon: field.icon,
            key: field.key,
            label: field.name,
            onClick: open(field),
          })),
          { key: 'divider-photo', type: 'divider' },
          onScan && {
            icon: <DocumentScanner />,
            key: 'scan',
            label: t('smartInput.scanToCreateTask'),
            onClick: onScan,
          },
          onSelectPhoto && {
            icon: <PhotoLibrary />,
            key: 'photo',
            label: t('smartInput.selectPhoto'),
            onClick: onSelectPhoto,
          },
          { key: 'divider-page', type: 'divider' },
          {
            disabled: files.uploading,
            icon: <OpenInFull />,
            key: 'full',
            label: t('addTask.openFullPage'),
            onClick: onOpenFullPage,
          },
        ]}
        trigger={
          <IconButton
            size='sm'
            variant='plain'
            color='neutral'
            aria-label={t('advancedOptions.more')}
            sx={{ borderRadius: 20, minHeight: 40, minWidth: 44 }}
          >
            <MoreHoriz />
          </IconButton>
        }
      />
      {scheduled && task.nextDueDate && reminderText && (
        <Typography level='body-sm' sx={{ width: '100%', px: 0.75 }}>
          <ReminderDelivery
            adaptive={hasAdaptiveReminder(task)}
            assignedTo={task.assignedTo}
            templates={templates}
          />
        </Typography>
      )}
    </Box>
  )
}

export default QuickAddChips
